import {
  synthesizeNarrationToDataUrl,
  type ApiRequest,
  type ApiResponse,
} from '../_ttsLib.js';

function buildQuickReply(params: {
  userMessage: string;
  topic: string;
  characterName: string;
}): { replyEn: string; replyKn: string; keyword: string } {
  const q = params.userMessage.trim();
  const cleanTopic = params.topic.trim() || 'Smart Learning';
  const shortChar = params.characterName.split('(')[0].trim() || 'Junior Bot';
  const lower = q.toLowerCase();

  if (/\b(hello|hi|hey|namaste|namaskara)\b/i.test(lower)) {
    return {
      replyEn: `Hello friend! I am ${shortChar}. Ask me anything about ${cleanTopic} and we can explore it together!`,
      replyKn: `ನಮಸ್ಕಾರ ಗೆಳೆಯ! ನಾನು ${shortChar}. ${cleanTopic} ಬಗ್ಗೆ ನಿಮಗೆ ಅನಿಸುವ ಯಾವುದೇ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ!`,
      keyword: 'HELLO',
    };
  }
  if (/\b(quiz|test|game|challenge|question)\b/i.test(lower)) {
    return {
      replyEn: `Let us play a quick brain challenge on ${cleanTopic}! Can you name one fun way we use it every day?`,
      replyKn: `ಬನ್ನಿ ${cleanTopic} ಬಗ್ಗೆ ಒಂದು ಚಿಕ್ಕ ರಸಪ್ರಶ್ನೆ ಆಡೋಣ!`,
      keyword: 'QUIZ',
    };
  }
  if (/\b(why|how|what|explain|example|meaning)\b/i.test(lower)) {
    return {
      replyEn: `Great question about ${cleanTopic}! Just like spotting clues in a puzzle, step-by-step patterns help us understand "${q.slice(0, 50)}" easily.`,
      replyKn: `ಅದ್ಭುತ ಪ್ರಶ್ನೆ! ${cleanTopic} ಅನ್ನು ಹಂತ-ಹಂತವಾಗಿ ಉದಾಹರಣೆಗಳೊಂದಿಗೆ ಸುಲಭವಾಗಿ ಕಲಿಯಬಹುದು.`,
      keyword: 'DISCOVER',
    };
  }
  return {
    replyEn: `I love that idea about "${q.slice(0, 55)}"! Connecting your curiosity with ${cleanTopic} turns every question into a cool discovery!`,
    replyKn: `ನಿಮ್ಮ ಆಲೋಚನೆ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ${cleanTopic} ನಲ್ಲಿ ಹಂತ-ಹಂತವಾಗಿ ಅಭ್ಯಾಸ ಮಾಡಿದರೆ ನೀವೂ ಹೊಸದನ್ನು ಸೃಷ್ಟಿಸಬಹುದು!`,
    keyword: 'CURIOUS',
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = req.body || {};
    const message =
      typeof body.message === 'string' ? body.message.trim().slice(0, 400) : '';
    if (!message) {
      res.status(400).json({ error: 'Message is required for two-way interaction.' });
      return;
    }

    const topic =
      typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : 'Smart Learning';
    const characterName =
      typeof body.characterName === 'string' ? body.characterName.trim().slice(0, 80) : 'Junior Bot';
    const ageGroup = typeof body.ageGroup === 'string' ? body.ageGroup : '7-9';
    const language = typeof body.language === 'string' ? body.language : 'English';
    const voiceStyle = typeof body.voiceStyle === 'string' ? body.voiceStyle : 'Friendly Robot';

    const reply = buildQuickReply({
      userMessage: message,
      topic,
      characterName,
    });

    const speech = await synthesizeNarrationToDataUrl({
      narrationEn: reply.replyEn,
      narrationKn: reply.replyKn,
      language,
      voiceStyle,
      ageGroup,
    });

    res.status(200).json({
      replyEn: reply.replyEn,
      replyKn: reply.replyKn,
      keyword: reply.keyword,
      audioUrl: speech.audioUrl,
      durationSec: speech.durationSec,
      visemes: speech.visemes,
      voiceName: speech.voiceName,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Interactive reply failed.',
    });
  }
}
