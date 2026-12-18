import {
  synthesizeNarrationToDataUrl,
  type ApiRequest,
  type ApiResponse,
} from '../_ttsLib.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = req.body || {};
    const narrationEn =
      typeof body.narrationEn === 'string' ? body.narrationEn.slice(0, 1200) : '';
    const narrationKn =
      typeof body.narrationKn === 'string' ? body.narrationKn.slice(0, 1200) : '';

    if (!narrationEn.trim() && !narrationKn.trim()) {
      res.status(400).json({ error: 'Narration text is required.' });
      return;
    }

    const result = await synthesizeNarrationToDataUrl({
      narrationEn,
      narrationKn,
      language: typeof body.language === 'string' ? body.language : 'English',
      voiceStyle:
        typeof body.voiceStyle === 'string' ? body.voiceStyle : 'Friendly Female Teacher',
      ageGroup: typeof body.ageGroup === 'string' ? body.ageGroup : '7-9',
    });

    res.status(200).json({
      audioUrl: result.audioUrl,
      durationSec: result.durationSec,
      visemes: result.visemes,
      voiceName: result.voiceName,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'TTS synthesis failed.',
    });
  }
}
