import {
  synthesizeNarrationToDataUrl,
  type ApiRequest,
  type ApiResponse,
  type VisemeEvent,
} from '../_ttsLib.js';

interface DialogueTurnInput {
  speaker: 'primary' | 'secondary';
  textEn: string;
  textKn: string;
  keyword: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = req.body || {};
    const rawTurns = Array.isArray(body.turns) ? (body.turns as DialogueTurnInput[]) : [];
    const validTurns = rawTurns.filter((t) => (t.textEn || '').trim() || (t.textKn || '').trim());

    if (validTurns.length === 0) {
      res.status(400).json({ error: 'At least one dialogue turn is required.' });
      return;
    }

    const language = typeof body.language === 'string' ? body.language : 'English';
    const primaryVoiceStyle =
      typeof body.primaryVoiceStyle === 'string' ? body.primaryVoiceStyle : 'Friendly Robot';
    const secondaryVoiceStyle =
      typeof body.secondaryVoiceStyle === 'string' ? body.secondaryVoiceStyle : 'Young Narrator';
    const ageGroup = typeof body.ageGroup === 'string' ? body.ageGroup : '7-9';

    const synthesized = await Promise.all(
      validTurns.map(async (turn) => {
        const voiceStyle = turn.speaker === 'secondary' ? secondaryVoiceStyle : primaryVoiceStyle;
        const speech = await synthesizeNarrationToDataUrl({
          narrationEn: turn.textEn || '',
          narrationKn: turn.textKn || '',
          language,
          voiceStyle,
          ageGroup,
        });
        return { turn, speech };
      })
    );

    const mergedBuffer = Buffer.concat(synthesized.map((item) => item.speech.buffer));
    const pauseSec = 0.22;
    const turnsMeta: Array<{
      speaker: 'primary' | 'secondary';
      startSec: number;
      endSec: number;
      textEn: string;
      textKn: string;
      keyword: string;
      audioUrl: string;
      visemes: VisemeEvent[];
    }> = [];
    const primaryVisemes: VisemeEvent[] = [];
    const secondaryVisemes: VisemeEvent[] = [];

    let cursor = 0;
    for (let i = 0; i < synthesized.length; i++) {
      const item = synthesized[i];
      const startSec = cursor;
      const endSec = cursor + item.speech.durationSec;
      const shifted = item.speech.visemes.map((v) => ({
        ...v,
        startSec: startSec + v.startSec,
        endSec: startSec + v.endSec,
      }));

      turnsMeta.push({
        speaker: item.turn.speaker,
        startSec,
        endSec,
        textEn: item.turn.textEn || '',
        textKn: item.turn.textKn || '',
        keyword: item.turn.keyword || 'LEARN',
        audioUrl: item.speech.audioUrl,
        visemes: shifted,
      });

      if (item.turn.speaker === 'primary') {
        primaryVisemes.push(...shifted);
        secondaryVisemes.push({ startSec, endSec, viseme: 'smile' });
      } else {
        secondaryVisemes.push(...shifted);
        primaryVisemes.push({ startSec, endSec, viseme: 'smile' });
      }

      cursor = endSec;
      if (i < synthesized.length - 1) {
        cursor += pauseSec;
      }
    }

    res.status(200).json({
      audioUrl: `data:audio/mpeg;base64,${mergedBuffer.toString('base64')}`,
      durationSec: cursor,
      turns: turnsMeta,
      primaryVisemes,
      secondaryVisemes,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Dialogue synthesis failed.',
    });
  }
}
