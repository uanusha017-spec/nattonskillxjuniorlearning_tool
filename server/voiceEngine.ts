import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type {
  AgeGroup,
  VideoLanguage,
  VisemeEvent,
  VisemeState,
  VoiceStyle,
} from '../src/types/studio.ts';

const execFileAsync = promisify(execFile);

const TTS_CACHE_DIR = path.resolve('/tmp/natton_tts_cache');
fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });

// Purge any incomplete/silent fallback cache files lacking valid .json metadata
try {
  for (const file of fs.readdirSync(TTS_CACHE_DIR)) {
    if (file.endsWith('.mp3') || file.endsWith('.wav')) {
      const base = file.replace(/\.(mp3|wav)$/, '').replace(/_(en|kn)$/, '');
      const metaFile = path.join(TTS_CACHE_DIR, `${base}.json`);
      if (!fs.existsSync(metaFile)) {
        try {
          fs.unlinkSync(path.join(TTS_CACHE_DIR, file));
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
} catch {
  // Ignore startup cache scan errors
}

// Concurrency limiter so simultaneous scene/turn calls never flood MsEdgeTTS sockets
const MAX_CONCURRENT_TTS = 2;
let activeTtsCount = 0;
const ttsWaitQueue: Array<() => void> = [];

async function withTtsConcurrencySlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeTtsCount >= MAX_CONCURRENT_TTS) {
    await new Promise<void>((resolve) => ttsWaitQueue.push(resolve));
  }
  activeTtsCount += 1;
  try {
    return await fn();
  } finally {
    activeTtsCount = Math.max(0, activeTtsCount - 1);
    const next = ttsWaitQueue.shift();
    if (next) next();
  }
}

export function sanitizeSpeechText(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/&amp;/gi, ' and ')
    .replace(/&lt;/gi, ' less than ')
    .replace(/&gt;/gi, ' greater than ')
    .replace(/&/g, ' and ')
    .replace(/<=/g, ' less than or equal to ')
    .replace(/>=/g, ' greater than or equal to ')
    .replace(/->|=>|→/g, ', then ')
    .replace(/</g, ' less than ')
    .replace(/>/g, ' greater than ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, ', ')
    .replace(/[•·★☆✓✔❓💡🚀🌟✨]/g, ' ')
    .replace(/[_#*~`^{}[\]|\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || !/[a-zA-Z0-9\u0C80-\u0CFF]/.test(cleaned)) {
    return 'Let us explore this step together.';
  }
  return cleaned;
}

interface WordTiming {
  text: string;
  startSec: number;
  endSec: number;
}

export interface SynthesizedSpeechResult {
  wavPath: string;
  mp3Path: string;
  durationSec: number;
  visemes: VisemeEvent[];
  voiceName: string;
}

function pickNeuralVoice(voiceStyle: VoiceStyle, lang: 'en' | 'kn'): string {
  if (lang === 'kn') {
    return voiceStyle === 'Friendly Male Teacher' || voiceStyle === 'Friendly Robot'
      ? 'kn-IN-GaganNeural'
      : 'kn-IN-SapnaNeural';
  }
  switch (voiceStyle) {
    case 'Friendly Male Teacher':
      return 'en-IN-PrabhatNeural';
    case 'Young Narrator':
      return 'en-US-AnaNeural';
    case 'Storytelling Voice':
      return 'en-US-AriaNeural';
    case 'Energetic Presenter':
      return 'en-US-JennyNeural';
    case 'Friendly Robot':
      return 'en-US-AnaNeural';
    case 'Friendly Female Teacher':
    default:
      return 'en-IN-NeerjaNeural';
  }
}

function getFallbackVoiceList(primary: string, lang: 'en' | 'kn'): string[] {
  const candidates =
    lang === 'kn'
      ? [primary, 'kn-IN-SapnaNeural', 'kn-IN-GaganNeural']
      : [primary, 'en-IN-NeerjaNeural', 'en-US-JennyNeural', 'en-US-AriaNeural'];
  return Array.from(new Set(candidates));
}

function letterToViseme(ch: string): VisemeState {
  const c = ch.toLowerCase();
  if ('mbp'.includes(c)) return 'closed';
  if ('ouwq'.includes(c)) return 'round_o';
  if ('a'.includes(c)) return 'wide_ah';
  return 'mid_e';
}

export function buildVisemesFromWords(words: WordTiming[], totalDurationSec: number): VisemeEvent[] {
  const events: VisemeEvent[] = [];
  let cursor = 0;

  for (const w of words) {
    const start = Math.max(cursor, w.startSec);
    const end = Math.max(start + 0.06, w.endSec);

    if (start - cursor > 0.14) {
      events.push({ startSec: cursor, endSec: start, viseme: 'smile' });
    } else if (start > cursor) {
      events.push({ startSec: cursor, endSec: start, viseme: 'closed' });
    }

    const letters = w.text.replace(/[^a-zA-Z\u0C80-\u0CFF]/g, '');
    if (letters.length <= 1) {
      events.push({ startSec: start, endSec: end, viseme: 'wide_ah', word: w.text });
    } else {
      // Group word into 2-4 natural syllable mouth shapes
      const chunkCount = Math.min(4, Math.max(2, Math.ceil(letters.length / 2.5)));
      const step = (end - start) / chunkCount;
      for (let i = 0; i < chunkCount; i++) {
        const sampleChar = letters[Math.min(letters.length - 1, Math.floor((i * letters.length) / chunkCount))];
        // Ensure dynamic alternation between open and closed/mid shapes
        let v = letterToViseme(sampleChar);
        if (i > 0 && events[events.length - 1]?.viseme === v) {
          v = v === 'wide_ah' ? 'mid_e' : v === 'closed' ? 'wide_ah' : 'wide_ah';
        }
        events.push({
          startSec: start + i * step,
          endSec: start + (i + 1) * step,
          viseme: v,
          word: w.text,
        });
      }
    }
    cursor = end;
  }

  if (totalDurationSec > cursor) {
    events.push({ startSec: cursor, endSec: totalDurationSec, viseme: 'smile' });
  }

  return events.filter((e) => e.endSec - e.startSec >= 0.02);
}

function buildFallbackVisemes(text: string, totalDurationSec: number): VisemeEvent[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [{ startSec: 0, endSec: totalDurationSec, viseme: 'smile' }];
  }
  const usableDur = Math.max(1, totalDurationSec - 0.5);
  const perWord = usableDur / tokens.length;
  const words: WordTiming[] = tokens.map((t, idx) => ({
    text: t,
    startSec: 0.25 + idx * perWord,
    endSec: 0.25 + idx * perWord + perWord * 0.85,
  }));
  return buildVisemesFromWords(words, totalDurationSec);
}

async function synthesizeSingleSegmentOnce(params: {
  text: string;
  voiceName: string;
  ratePct: string;
  mp3Path: string;
}): Promise<{ words: WordTiming[]; voiceName: string }> {
  return withTtsConcurrencySlot(async () => {
    const safeText = sanitizeSpeechText(params.text);
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(params.voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
        wordBoundaryEnabled: true,
      });

      const { audioStream, metadataStream } = tts.toStream(safeText, {
        rate: params.ratePct,
      });

      const chunks: Buffer[] = [];
      const words: WordTiming[] = [];

      audioStream.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      metadataStream?.on('data', (raw: Buffer | string) => {
        try {
          const parsed = JSON.parse(raw.toString()) as {
            Metadata?: Array<{
              Type?: string;
              Data?: { Offset?: number; Duration?: number; text?: { Text?: string } };
            }>;
          };
          for (const item of parsed.Metadata || []) {
            if (item.Type === 'WordBoundary' && item.Data) {
              const startSec = (item.Data.Offset || 0) / 10_000_000;
              const durSec = Math.max(0.08, (item.Data.Duration || 1_200_000) / 10_000_000);
              words.push({
                text: item.Data.text?.Text || '',
                startSec,
                endSec: startSec + durSec,
              });
            }
          }
        } catch {
          // Ignore partial metadata frames
        }
      });

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('TTS stream timeout')), 18000);
        audioStream.on('end', () => {
          clearTimeout(timeout);
          resolve();
        });
        audioStream.on('error', (err: Error) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      if (chunks.length === 0) {
        throw new Error('Empty audio stream returned by TTS.');
      }
      const combinedBuf = Buffer.concat(chunks);
      if (combinedBuf.length < 512) {
        throw new Error('Truncated audio stream returned by TTS.');
      }
      fs.writeFileSync(params.mp3Path, combinedBuf);
      return { words, voiceName: params.voiceName };
    } finally {
      try {
        tts.close();
      } catch {
        // Ignore close error
      }
    }
  });
}

async function synthesizeSingleSegment(params: {
  text: string;
  voiceName: string;
  lang: 'en' | 'kn';
  ratePct: string;
  mp3Path: string;
}): Promise<{ words: WordTiming[]; voiceName: string }> {
  const candidates = getFallbackVoiceList(params.voiceName, params.lang);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < candidates.length + 1; attempt++) {
    const chosenVoice = candidates[Math.min(attempt, candidates.length - 1)];
    try {
      return await synthesizeSingleSegmentOnce({
        text: params.text,
        voiceName: chosenVoice,
        ratePct: params.ratePct,
        mp3Path: params.mp3Path,
      });
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Neural TTS synthesis failed after retries.');
}

async function getAudioDurationSec(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  return Math.max(0.5, Number.parseFloat(stdout.trim()) || 1);
}

export async function synthesizeHumanNarration(params: {
  narrationEn: string;
  narrationKn: string;
  language: VideoLanguage;
  voiceStyle: VoiceStyle;
  ageGroup: AgeGroup;
}): Promise<SynthesizedSpeechResult> {
  const ratePct = params.ageGroup === '4-6' ? '-8%' : params.ageGroup === '7-9' ? '-3%' : '+0%';
  const cacheKey = crypto
    .createHash('sha1')
    .update(
      JSON.stringify({
        v: 2,
        en: params.narrationEn,
        kn: params.narrationKn,
        language: params.language,
        voiceStyle: params.voiceStyle,
        ratePct,
      })
    )
    .digest('hex')
    .slice(0, 16);

  const mp3Path = path.join(TTS_CACHE_DIR, `${cacheKey}.mp3`);
  const wavPath = path.join(TTS_CACHE_DIR, `${cacheKey}.wav`);
  const metaPath = path.join(TTS_CACHE_DIR, `${cacheKey}.json`);

  if (fs.existsSync(wavPath) && fs.existsSync(mp3Path) && fs.existsSync(metaPath)) {
    const cached = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
      durationSec: number;
      visemes: VisemeEvent[];
      voiceName: string;
    };
    return {
      wavPath,
      mp3Path,
      durationSec: cached.durationSec,
      visemes: cached.visemes,
      voiceName: cached.voiceName,
    };
  }

  try {
    let allWords: WordTiming[] = [];
    let primaryVoice = pickNeuralVoice(params.voiceStyle, params.language === 'Kannada' ? 'kn' : 'en');

    if (params.language === 'Kannada') {
      const hasKn = /[\u0C80-\u0CFF]/.test(params.narrationKn);
      const text = (hasKn ? params.narrationKn : params.narrationEn).trim();
      const seg = await synthesizeSingleSegment({
        text,
        voiceName: pickNeuralVoice(params.voiceStyle, hasKn ? 'kn' : 'en'),
        lang: hasKn ? 'kn' : 'en',
        ratePct,
        mp3Path,
      });
      allWords = seg.words;
      primaryVoice = seg.voiceName;
    } else if (params.language === 'English + Kannada' && params.narrationKn.trim()) {
      const enMp3 = path.join(TTS_CACHE_DIR, `${cacheKey}_en.mp3`);
      const knMp3 = path.join(TTS_CACHE_DIR, `${cacheKey}_kn.mp3`);

      const enSeg = await synthesizeSingleSegment({
        text: params.narrationEn.trim() || params.narrationKn.trim(),
        voiceName: pickNeuralVoice(params.voiceStyle, 'en'),
        lang: 'en',
        ratePct,
        mp3Path: enMp3,
      });
      const enDur = await getAudioDurationSec(enMp3);
      primaryVoice = enSeg.voiceName;

      const knSeg = await synthesizeSingleSegment({
        text: params.narrationKn.trim(),
        voiceName: pickNeuralVoice(params.voiceStyle, 'kn'),
        lang: 'kn',
        ratePct,
        mp3Path: knMp3,
      });

      // Merge EN + 0.3s pause + KN cleanly via FFmpeg into wav & mp3
      await execFileAsync('ffmpeg', [
        '-y',
        '-i', enMp3,
        '-i', knMp3,
        '-filter_complex', '[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a0];aevalsrc=0:d=0.3:s=44100:c=stereo[sil];[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a1];[a0][sil][a1]concat=n=3:v=0:a=1[out]',
        '-map', '[out]',
        '-ar', '44100', '-ac', '2',
        wavPath,
      ]);
      await execFileAsync('ffmpeg', ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-q:a', '4', mp3Path]);

      const knOffset = enDur + 0.3;
      allWords = [
        ...enSeg.words,
        ...knSeg.words.map((w) => ({
          ...w,
          startSec: w.startSec + knOffset,
          endSec: w.endSec + knOffset,
        })),
      ];
    } else {
      const seg = await synthesizeSingleSegment({
        text: params.narrationEn.trim() || params.narrationKn.trim(),
        voiceName: pickNeuralVoice(params.voiceStyle, 'en'),
        lang: 'en',
        ratePct,
        mp3Path,
      });
      allWords = seg.words;
      primaryVoice = seg.voiceName;
    }

    if (!fs.existsSync(wavPath)) {
      await execFileAsync('ffmpeg', [
        '-y',
        '-i', mp3Path,
        '-ar', '44100',
        '-ac', '2',
        wavPath,
      ]);
    }

    const durationSec = await getAudioDurationSec(wavPath);
    const visemes =
      allWords.length > 0
        ? buildVisemesFromWords(allWords, durationSec)
        : buildFallbackVisemes(params.narrationEn, durationSec);

    fs.writeFileSync(
      metaPath,
      JSON.stringify({ durationSec, visemes, voiceName: primaryVoice }),
      'utf8'
    );

    return { wavPath, mp3Path, durationSec, visemes, voiceName: primaryVoice };
  } catch (err) {
    console.warn('TTS synthesis failed even after retries:', err instanceof Error ? err.message : err);
    // Do NOT write metaPath so future renders retry live neural voice cleanly
    const fallbackDur = Math.max(3, Math.round(params.narrationEn.split(/\s+/).length * 0.42));
    await execFileAsync('ffmpeg', [
      '-y',
      '-f', 'lavfi',
      '-i', `aevalsrc=0.01*sin(2*PI*220*t):d=${fallbackDur}:s=44100:c=stereo`,
      wavPath,
    ]);
    await execFileAsync('ffmpeg', ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-q:a', '4', mp3Path]);
    const visemes = buildFallbackVisemes(params.narrationEn, fallbackDur);
    return {
      wavPath,
      mp3Path,
      durationSec: fallbackDur,
      visemes,
      voiceName: 'Local Cadence Fallback',
    };
  }
}

export interface DialogueTurnAudioMeta {
  speaker: 'primary' | 'secondary';
  startSec: number;
  endSec: number;
  textEn: string;
  textKn: string;
  keyword: string;
  audioUrl: string;
  visemes: VisemeEvent[];
}

export interface SynthesizedDialogueResult {
  wavPath: string;
  mp3Path: string;
  durationSec: number;
  turns: DialogueTurnAudioMeta[];
  primaryVisemes: VisemeEvent[];
  secondaryVisemes: VisemeEvent[];
}

export async function synthesizeTwoWayDialogue(params: {
  turns: Array<{
    speaker: 'primary' | 'secondary';
    textEn: string;
    textKn: string;
    keyword: string;
  }>;
  language: VideoLanguage;
  primaryVoiceStyle: VoiceStyle;
  secondaryVoiceStyle: VoiceStyle;
  ageGroup: AgeGroup;
}): Promise<SynthesizedDialogueResult> {
  const validTurns = params.turns.filter((t) => t.textEn.trim() || t.textKn.trim());
  if (validTurns.length === 0) {
    throw new Error('At least one dialogue turn is required.');
  }

  const cacheKey = crypto
    .createHash('sha1')
    .update(JSON.stringify({ v: 2, ...params }))
    .digest('hex')
    .slice(0, 16);

  const combinedWav = path.join(TTS_CACHE_DIR, `dlg_${cacheKey}.wav`);
  const combinedMp3 = path.join(TTS_CACHE_DIR, `dlg_${cacheKey}.mp3`);
  const combinedMeta = path.join(TTS_CACHE_DIR, `dlg_${cacheKey}.json`);

  if (fs.existsSync(combinedWav) && fs.existsSync(combinedMp3) && fs.existsSync(combinedMeta)) {
    const cached = JSON.parse(fs.readFileSync(combinedMeta, 'utf8')) as {
      durationSec: number;
      turns: DialogueTurnAudioMeta[];
      primaryVisemes: VisemeEvent[];
      secondaryVisemes: VisemeEvent[];
    };
    return {
      wavPath: combinedWav,
      mp3Path: combinedMp3,
      ...cached,
    };
  }

  const turnOutputs: Array<{
    wavPath: string;
    audioUrl: string;
    durationSec: number;
    visemes: VisemeEvent[];
    speaker: 'primary' | 'secondary';
    textEn: string;
    textKn: string;
    keyword: string;
    isRealVoice: boolean;
  }> = [];

  for (const t of validTurns) {
    const voiceStyle = t.speaker === 'secondary' ? params.secondaryVoiceStyle : params.primaryVoiceStyle;
    const synth = await synthesizeHumanNarration({
      narrationEn: t.textEn,
      narrationKn: t.textKn,
      language: params.language,
      voiceStyle,
      ageGroup: params.ageGroup,
    });
    turnOutputs.push({
      wavPath: synth.wavPath,
      audioUrl: `/api/tts/audio/${path.basename(synth.mp3Path)}`,
      durationSec: synth.durationSec,
      visemes: synth.visemes,
      speaker: t.speaker,
      textEn: t.textEn,
      textKn: t.textKn,
      keyword: t.keyword,
      isRealVoice: synth.voiceName !== 'Local Cadence Fallback',
    });
  }

  const defaultPauseSec = 0.25;
  const pauseBeforeTurn = (nextIdx: number) =>
    turnOutputs[nextIdx]?.keyword?.startsWith('ANSWER') ? 0.95 : defaultPauseSec;

  if (turnOutputs.length === 1) {
    fs.copyFileSync(turnOutputs[0].wavPath, combinedWav);
  } else {
    const inputArgs: string[] = ['-y'];
    const filterNodes: string[] = [];
    const concatRefs: string[] = [];

    turnOutputs.forEach((t, idx) => {
      inputArgs.push('-i', t.wavPath);
      filterNodes.push(
        `[${idx}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[t${idx}]`
      );
      concatRefs.push(`[t${idx}]`);
      if (idx < turnOutputs.length - 1) {
        const gap = pauseBeforeTurn(idx + 1);
        filterNodes.push(`aevalsrc=0:d=${gap}:s=44100:c=stereo[sil${idx}]`);
        concatRefs.push(`[sil${idx}]`);
      }
    });

    filterNodes.push(`${concatRefs.join('')}concat=n=${concatRefs.length}:v=0:a=1[out]`);

    await execFileAsync('ffmpeg', [
      ...inputArgs,
      '-filter_complex', filterNodes.join(';'),
      '-map', '[out]',
      '-ar', '44100',
      '-ac', '2',
      combinedWav,
    ]);
  }

  await execFileAsync('ffmpeg', ['-y', '-i', combinedWav, '-codec:a', 'libmp3lame', '-q:a', '4', combinedMp3]);
  const totalDurationSec = await getAudioDurationSec(combinedWav);

  const turnsMeta: DialogueTurnAudioMeta[] = [];
  const primaryVisemes: VisemeEvent[] = [];
  const secondaryVisemes: VisemeEvent[] = [];
  let cursor = 0;

  for (let i = 0; i < turnOutputs.length; i++) {
    const t = turnOutputs[i];
    const startSec = cursor;
    const endSec = cursor + t.durationSec;

    const shiftedVisemes = t.visemes.map((v) => ({
      ...v,
      startSec: startSec + v.startSec,
      endSec: startSec + v.endSec,
    }));

    turnsMeta.push({
      speaker: t.speaker,
      startSec,
      endSec,
      textEn: t.textEn,
      textKn: t.textKn,
      keyword: t.keyword,
      audioUrl: t.audioUrl,
      visemes: shiftedVisemes,
    });

    if (t.speaker === 'primary') {
      primaryVisemes.push(...shiftedVisemes);
      secondaryVisemes.push({ startSec, endSec, viseme: 'smile' });
    } else {
      secondaryVisemes.push(...shiftedVisemes);
      primaryVisemes.push({ startSec, endSec, viseme: 'smile' });
    }

    cursor = endSec;
    if (i < turnOutputs.length - 1) {
      const gap = pauseBeforeTurn(i + 1);
      primaryVisemes.push({ startSec: cursor, endSec: cursor + gap, viseme: 'smile' });
      secondaryVisemes.push({ startSec: cursor, endSec: cursor + gap, viseme: 'smile' });
      cursor += gap;
    }
  }

  if (turnOutputs.every((t) => t.isRealVoice)) {
    fs.writeFileSync(
      combinedMeta,
      JSON.stringify({
        durationSec: totalDurationSec,
        turns: turnsMeta,
        primaryVisemes,
        secondaryVisemes,
      }),
      'utf8'
    );
  }

  return {
    wavPath: combinedWav,
    mp3Path: combinedMp3,
    durationSec: totalDurationSec,
    turns: turnsMeta,
    primaryVisemes,
    secondaryVisemes,
  };
}

