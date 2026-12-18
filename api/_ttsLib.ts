import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export type VisemeState = 'closed' | 'mid_e' | 'wide_ah' | 'round_o' | 'smile';

export interface VisemeEvent {
  startSec: number;
  endSec: number;
  viseme: VisemeState;
  word?: string;
}

export interface WordTiming {
  text: string;
  startSec: number;
  endSec: number;
}

export interface ApiRequest {
  method?: string;
  body?: Record<string, unknown>;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export function pickNeuralVoice(voiceStyle: string, lang: 'en' | 'kn'): string {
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

function letterToViseme(ch: string): VisemeState {
  const c = ch.toLowerCase();
  if ('mbp'.includes(c)) return 'closed';
  if ('ouwq'.includes(c)) return 'round_o';
  if ('a'.includes(c)) return 'wide_ah';
  return 'mid_e';
}

export function buildVisemesFromWords(
  words: WordTiming[],
  totalDurationSec: number
): VisemeEvent[] {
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
      const chunkCount = Math.min(4, Math.max(2, Math.ceil(letters.length / 2.5)));
      const step = (end - start) / chunkCount;
      for (let i = 0; i < chunkCount; i++) {
        const sampleChar =
          letters[Math.min(letters.length - 1, Math.floor((i * letters.length) / chunkCount))];
        let v = letterToViseme(sampleChar);
        if (i > 0 && events[events.length - 1]?.viseme === v) {
          v = v === 'wide_ah' ? 'mid_e' : 'wide_ah';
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

export function buildFallbackVisemes(text: string, totalDurationSec: number): VisemeEvent[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [{ startSec: 0, endSec: totalDurationSec, viseme: 'smile' }];
  }
  const usableDur = Math.max(1, totalDurationSec - 0.35);
  const perWord = usableDur / tokens.length;
  const words: WordTiming[] = tokens.map((t, idx) => ({
    text: t,
    startSec: 0.15 + idx * perWord,
    endSec: 0.15 + idx * perWord + perWord * 0.85,
  }));
  return buildVisemesFromWords(words, totalDurationSec);
}

export async function synthesizeMp3Clip(params: {
  text: string;
  voiceName: string;
  ratePct: string;
}): Promise<{ buffer: Buffer; durationSec: number; visemes: VisemeEvent[] }> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      params.voiceName,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
      { wordBoundaryEnabled: true }
    );

    const { audioStream, metadataStream } = tts.toStream(params.text, {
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
      audioStream.on('end', () => resolve());
      audioStream.on('error', (err: Error) => reject(err));
    });

    const buffer = Buffer.concat(chunks);
    if (buffer.length === 0) {
      throw new Error('Empty audio stream returned by TTS.');
    }

    // 48 kbps CBR MP3 = 6000 bytes per second
    const byteDurationSec = buffer.length / 6000;
    const lastWordEnd = words.length > 0 ? words[words.length - 1].endSec + 0.15 : 0;
    const durationSec = Math.max(0.6, byteDurationSec, lastWordEnd);
    const visemes =
      words.length > 0
        ? buildVisemesFromWords(words, durationSec)
        : buildFallbackVisemes(params.text, durationSec);

    return { buffer, durationSec, visemes };
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore close errors
    }
  }
}

export async function synthesizeNarrationToDataUrl(params: {
  narrationEn: string;
  narrationKn: string;
  language: string;
  voiceStyle: string;
  ageGroup: string;
}): Promise<{
  buffer: Buffer;
  audioUrl: string;
  durationSec: number;
  visemes: VisemeEvent[];
  voiceName: string;
}> {
  const ratePct = params.ageGroup === '4-6' ? '-8%' : params.ageGroup === '7-9' ? '-3%' : '+0%';
  const enText = params.narrationEn.trim();
  const knText = params.narrationKn.trim();

  if (params.language === 'Kannada' && knText) {
    const voiceName = pickNeuralVoice(params.voiceStyle, 'kn');
    const clip = await synthesizeMp3Clip({ text: knText, voiceName, ratePct });
    return {
      buffer: clip.buffer,
      audioUrl: `data:audio/mpeg;base64,${clip.buffer.toString('base64')}`,
      durationSec: clip.durationSec,
      visemes: clip.visemes,
      voiceName,
    };
  }

  if (params.language === 'English + Kannada' && enText && knText) {
    const enVoice = pickNeuralVoice(params.voiceStyle, 'en');
    const knVoice = pickNeuralVoice(params.voiceStyle, 'kn');
    const [enClip, knClip] = await Promise.all([
      synthesizeMp3Clip({ text: enText, voiceName: enVoice, ratePct }),
      synthesizeMp3Clip({ text: knText, voiceName: knVoice, ratePct }),
    ]);
    const combined = Buffer.concat([enClip.buffer, knClip.buffer]);
    const visemes = [
      ...enClip.visemes,
      ...knClip.visemes.map((v) => ({
        ...v,
        startSec: v.startSec + enClip.durationSec,
        endSec: v.endSec + enClip.durationSec,
      })),
    ];
    return {
      buffer: combined,
      audioUrl: `data:audio/mpeg;base64,${combined.toString('base64')}`,
      durationSec: enClip.durationSec + knClip.durationSec,
      visemes,
      voiceName: enVoice,
    };
  }

  const voiceName = pickNeuralVoice(params.voiceStyle, 'en');
  const clip = await synthesizeMp3Clip({ text: enText || knText, voiceName, ratePct });
  return {
    buffer: clip.buffer,
    audioUrl: `data:audio/mpeg;base64,${clip.buffer.toString('base64')}`,
    durationSec: clip.durationSec,
    visemes: clip.visemes,
    voiceName,
  };
}
