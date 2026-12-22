import { GoogleGenAI } from '@google/genai';
import type {
  AgeGroup,
  GroundedResearchPayload,
  HomeworkQuestionItem,
  ResearchedSubTopicLesson,
  ResearchSourceCitation,
  VideoLanguage,
} from '../src/types/studio.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey.startsWith('MY_')) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to research live Google and YouTube sources.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower === '169.254.169.254'
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower)) return true;
  const m172 = lower.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function sanitizeReferenceUrls(rawUrls: unknown): string[] {
  if (!Array.isArray(rawUrls)) return [];
  const safe: string[] = [];
  for (const item of rawUrls) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      if (isBlockedHostname(parsed.hostname)) continue;
      safe.push(parsed.toString());
      if (safe.length >= 6) break;
    } catch {
      // Skip malformed URL
    }
  }
  return safe;
}

function extractUrlCitations(interaction: {
  steps?: Array<Record<string, unknown>>;
}): ResearchSourceCitation[] {
  const byUrl = new Map<string, ResearchSourceCitation>();
  for (const step of interaction.steps ?? []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.trim()) {
              if (!byUrl.has(ann.url)) {
                byUrl.set(ann.url, {
                  url: ann.url.trim(),
                  title:
                    typeof ann.title === 'string' && ann.title.trim()
                      ? ann.title.trim()
                      : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 10);
}

function normQuestionKey(q: string): string {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function researchTopicAndBuildScript(params: {
  mainTopic: string;
  subTopics: string[];
  ageGroup: AgeGroup;
  language: VideoLanguage;
  teacherName: string;
  studentName: string;
  referenceUrls?: string[];
  sourceText?: string;
}): Promise<GroundedResearchPayload> {
  const ai = getGeminiClient();
  const mainTopic = params.mainTopic.trim();
  const subTopics =
    params.subTopics.length > 0
      ? params.subTopics
      : [`Introduction to ${mainTopic}`, `How ${mainTopic} Works`, `Real-World Uses of ${mainTopic}`];
  const safeUrls = sanitizeReferenceUrls(params.referenceUrls);

  // Step 1: Live Google Search (+ optional YouTube/web URL Context) Research
  const searchTools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [
    { type: 'google_search' },
  ];
  if (safeUrls.length > 0) {
    searchTools.push({ type: 'url_context' });
  }

  const researchPrompt = [
    `Research comprehensive, accurate educational material for an online recorded class on:`,
    `Main Topic: "${mainTopic}"`,
    `Sub-Topics to explain clearly: ${subTopics.map((s, i) => `${i + 1}) ${s}`).join('; ')}`,
    `Target Student Age Group: ${params.ageGroup}.`,
    safeUrls.length > 0
      ? `Also read and extract key educational explanations from these reference/YouTube URLs: ${safeUrls.join(', ')}`
      : `Use Google Search to gather clear textbook definitions, verified facts, step-by-step mechanisms, numbers/dates where relevant, everyday Indian & global student examples, and educational video/article insights (including YouTube/NCERT/science/education references).`,
    params.sourceText?.trim()
      ? `Additional teacher notes/document context:\n${params.sourceText.trim().slice(0, 3500)}`
      : '',
    `Produce clear, factual study notes covering:`,
    `1) Clear introduction & definition of "${mainTopic}" and why each sub-topic matters.`,
    `2) Detailed explanation, working mechanism, key terms, and real-world example for EACH sub-topic (${subTopics.join(', ')}).`,
    `3) 25–30 distinct educational facts that can support varied practice questions.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const researchInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: researchPrompt,
    system_instruction:
      'You are an expert curriculum researcher. Use Google Search grounding to retrieve accurate, verifiable educational explanations tailored to students.',
    tools: searchTools,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const researchNotes = (researchInteraction.output_text || '').trim();
  if (!researchNotes) {
    throw new Error('Google Search research returned an empty response. Please try again.');
  }
  const sources = extractUrlCitations(
    researchInteraction as unknown as { steps?: Array<Record<string, unknown>> }
  );

  // Step 2: Convert Researched Facts into Structured Teacher-Student Script + Distinct In-Video Checks + 24-30 Home Assignment Q&As
  const structuredSchema = {
    type: 'object',
    properties: {
      overviewExplanationEn: {
        type: 'string',
        description:
          '2-3 clear sentences explaining what the Main Topic is and summarizing what the Sub-Topics cover for the start of the video.',
      },
      overviewExplanationKn: {
        type: 'string',
        description: 'Natural Kannada explanation of the Main Topic overview.',
      },
      overviewStudentReactionEn: {
        type: 'string',
        description: '1-2 curious student sentences responding to the overview.',
      },
      overviewStudentReactionKn: {
        type: 'string',
        description: 'Natural Kannada translation of the student reaction.',
      },
      introWarmupChecks: {
        type: 'array',
        description:
          'Exactly 2 quick warm-up check questions (1 quiz + 1 fill_blank) based directly on the opening explanation.',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', description: 'mcq or fill_blank' },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' },
          },
          required: ['type', 'question', 'options', 'answer', 'explanation'],
        },
      },
      subTopicLessons: {
        type: 'array',
        description: 'One complete detailed lesson module for EVERY requested sub-topic.',
        items: {
          type: 'object',
          properties: {
            subTopic: { type: 'string' },
            keyword: { type: 'string', description: '1-2 uppercase keyword words for chalkboard' },
            teacherExplanationEn: {
              type: 'string',
              description:
                'Detailed, factual 2-3 sentence teacher explanation specifically explaining this sub-topic with real concepts and mechanisms.',
            },
            teacherExplanationKn: { type: 'string' },
            studentResponseEn: {
              type: 'string',
              description: 'Insightful 1-2 sentence student question or aha moment about this sub-topic.',
            },
            studentResponseKn: { type: 'string' },
            realWorldExampleEn: {
              type: 'string',
              description: 'Concrete everyday example showing this sub-topic in action.',
            },
            realWorldExampleKn: { type: 'string' },
            inVideoQuestionType: { type: 'string', description: 'mcq or fill_blank' },
            inVideoQuestion: { type: 'string' },
            inVideoOptions: { type: 'array', items: { type: 'string' } },
            inVideoAnswer: { type: 'string' },
            inVideoExplanation: { type: 'string' },
          },
          required: [
            'subTopic',
            'keyword',
            'teacherExplanationEn',
            'teacherExplanationKn',
            'studentResponseEn',
            'studentResponseKn',
            'realWorldExampleEn',
            'realWorldExampleKn',
            'inVideoQuestionType',
            'inVideoQuestion',
            'inVideoOptions',
            'inVideoAnswer',
            'inVideoExplanation',
          ],
        },
      },
      lessonSummary: {
        type: 'string',
        description: 'Complete 2-3 sentence summary synthesizing the whole chapter.',
      },
      vocabulary: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            term: { type: 'string' },
            meaning: { type: 'string' },
          },
          required: ['term', 'meaning'],
        },
      },
      funFact: { type: 'string' },
      activity: { type: 'string' },
      homeAssignmentItems: {
        type: 'array',
        description:
          '26 COMPLETELY DIFFERENT questions and answers for the end Home Assignment stored in the Admin Panel (10 mcq, 10 fill_blank, 6 short_qa). MUST NOT repeat any question used in introWarmupChecks or subTopicLessons in-video questions!',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', description: 'mcq, fill_blank, or short_qa' },
            subTopic: { type: 'string' },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' },
          },
          required: ['type', 'subTopic', 'question', 'options', 'answer', 'explanation'],
        },
      },
      studyPracticeItems: {
        type: 'array',
        description:
          '6 additional distinct practice questions (2 mcq, 2 fill_blank, 2 short_qa) for the Study Companion PPTX/PDF, distinct from the video questions.',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', description: 'mcq, fill_blank, or short_qa' },
            subTopic: { type: 'string' },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' },
          },
          required: ['type', 'subTopic', 'question', 'options', 'answer', 'explanation'],
        },
      },
    },
    required: [
      'overviewExplanationEn',
      'overviewExplanationKn',
      'overviewStudentReactionEn',
      'overviewStudentReactionKn',
      'introWarmupChecks',
      'subTopicLessons',
      'lessonSummary',
      'vocabulary',
      'funFact',
      'activity',
      'homeAssignmentItems',
      'studyPracticeItems',
    ],
  };

  const scriptPrompt = [
    `Convert these Google-researched curriculum notes into an engaging Teacher (${params.teacherName}) + Student (${params.studentName}) online class script and assessment bank.`,
    `Main Topic: "${mainTopic}"`,
    `Sub-Topics (MUST cover ALL of these explicitly): ${subTopics.join(' | ')}`,
    `Age Group: ${params.ageGroup} | Language: ${params.language}`,
    `\nSTRICT PEDAGOGICAL RULES:`,
    `1. Opening Explanation ("overviewExplanationEn"): Directly explain WHAT "${mainTopic}" is and introduce all Sub-Topics with clear educational content—NOT a generic filler question.`,
    `2. Intro Warm-Up ("introWarmupChecks"): Provide 2 short checks (1 MCQ + 1 Fill in the Blank using "_____") testing the opening explanation.`,
    `3. Sub-Topic Lessons ("subTopicLessons"): Provide 1 dedicated entry per sub-topic with real factual explanations grounded in the research notes, plus a teacher-student dialogue and an in-between MCQ or Fill-in-the-Blank checkpoint.`,
    `4. Home Assignment ("homeAssignmentItems"): Generate AT LEAST 26 distinct questions (10 "mcq" with 4 options, 10 "fill_blank" containing "_____", and 6 "short_qa").`,
    `   CRITICAL: Every question in "homeAssignmentItems" and "studyPracticeItems" MUST BE DIFFERENT from the questions asked in "introWarmupChecks" and "subTopicLessons" inside the video!`,
    `\nRESEARCH NOTES FROM GOOGLE / WEB SOURCES:\n${researchNotes.slice(0, 12000)}`,
  ].join('\n');

  const jsonInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: scriptPrompt,
    system_instruction:
      'You are an interactive K-12 curriculum author. Output valid JSON strictly matching the schema. Keep explanations vivid, accurate, age-appropriate, and completely free of generic placeholder sentences.',
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: structuredSchema,
    },
    store: false,
  });

  const rawJson = (jsonInteraction.output_text || '').trim();
  if (!rawJson) {
    throw new Error('Failed to structure researched lesson into script JSON.');
  }

  const parsed = JSON.parse(rawJson) as {
    overviewExplanationEn: string;
    overviewExplanationKn: string;
    overviewStudentReactionEn: string;
    overviewStudentReactionKn: string;
    introWarmupChecks: Array<{
      type: string;
      question: string;
      options: string[];
      answer: string;
      explanation: string;
    }>;
    subTopicLessons: Array<{
      subTopic: string;
      keyword: string;
      teacherExplanationEn: string;
      teacherExplanationKn: string;
      studentResponseEn: string;
      studentResponseKn: string;
      realWorldExampleEn: string;
      realWorldExampleKn: string;
      inVideoQuestionType: string;
      inVideoQuestion: string;
      inVideoOptions: string[];
      inVideoAnswer: string;
      inVideoExplanation: string;
    }>;
    lessonSummary: string;
    vocabulary: Array<{ term: string; meaning: string }>;
    funFact: string;
    activity: string;
    homeAssignmentItems: Array<{
      type: string;
      subTopic: string;
      question: string;
      options: string[];
      answer: string;
      explanation: string;
    }>;
    studyPracticeItems: Array<{
      type: string;
      subTopic: string;
      question: string;
      options: string[];
      answer: string;
      explanation: string;
    }>;
  };

  // Deduplicate: collect normalized in-video questions so Homework NEVER repeats video questions
  const inVideoKeys = new Set<string>();
  const cleanIntroChecks = (parsed.introWarmupChecks || []).slice(0, 2).map((item, idx) => {
    inVideoKeys.add(normQuestionKey(item.question));
    const qType: 'mcq' | 'fill_blank' = item.type === 'fill_blank' || item.question.includes('_____')
      ? 'fill_blank'
      : idx === 1
        ? 'fill_blank'
        : 'mcq';
    return {
      type: qType,
      question: item.question.trim(),
      options:
        qType === 'mcq'
          ? (item.options && item.options.length >= 3 ? item.options.slice(0, 4) : [item.answer, 'Option B', 'Option C', 'Option D'])
          : undefined,
      answer: item.answer.trim(),
      explanation: item.explanation.trim(),
    };
  });

  const cleanSubTopics: ResearchedSubTopicLesson[] = (parsed.subTopicLessons || []).map((mod, idx) => {
    inVideoKeys.add(normQuestionKey(mod.inVideoQuestion));
    const qType: 'mcq' | 'fill_blank' =
      mod.inVideoQuestionType === 'fill_blank' || mod.inVideoQuestion.includes('_____')
        ? 'fill_blank'
        : 'mcq';
    return {
      subTopic: (mod.subTopic || subTopics[idx] || `Concept ${idx + 1}`).trim(),
      keyword: (mod.keyword || 'CONCEPT').toUpperCase().slice(0, 14),
      teacherExplanationEn: mod.teacherExplanationEn.trim(),
      teacherExplanationKn: mod.teacherExplanationKn.trim(),
      studentResponseEn: mod.studentResponseEn.trim(),
      studentResponseKn: mod.studentResponseKn.trim(),
      realWorldExampleEn: mod.realWorldExampleEn.trim(),
      realWorldExampleKn: mod.realWorldExampleKn.trim(),
      inVideoCheck: {
        type: qType,
        question: mod.inVideoQuestion.trim(),
        options:
          qType === 'mcq'
            ? (mod.inVideoOptions && mod.inVideoOptions.length >= 3
                ? mod.inVideoOptions.slice(0, 4)
                : [mod.inVideoAnswer, 'Not applicable', 'Unrelated factor', 'None of these'])
            : undefined,
        answer: mod.inVideoAnswer.trim(),
        explanation: mod.inVideoExplanation.trim(),
      },
    };
  });

  const seenHwKeys = new Set<string>(inVideoKeys);
  const normalizeItem = (
    raw: {
      type: string;
      subTopic: string;
      question: string;
      options: string[];
      answer: string;
      explanation: string;
    },
    idPrefix: string,
    index: number
  ): HomeworkQuestionItem | null => {
    const qText = (raw.question || '').trim();
    const aText = (raw.answer || '').trim();
    if (!qText || !aText) return null;
    const key = normQuestionKey(qText);
    if (seenHwKeys.has(key)) return null;
    seenHwKeys.add(key);

    const qType: HomeworkQuestionItem['type'] =
      raw.type === 'fill_blank'
        ? 'fill_blank'
        : raw.type === 'short_qa'
          ? 'short_qa'
          : 'mcq';

    return {
      id: `${idPrefix}_${index + 1}`,
      type: qType,
      subTopic: (raw.subTopic || mainTopic).trim(),
      question: qText,
      ...(qType === 'mcq'
        ? {
            options:
              raw.options && raw.options.length >= 3
                ? raw.options.slice(0, 4)
                : [aText, 'Unrelated concept', 'Only decorative step', 'None of the above'],
          }
        : {}),
      answer: aText,
      explanation: (raw.explanation || `Grounded in "${raw.subTopic || mainTopic}".`).trim(),
    };
  };

  const homeAssignmentItems: HomeworkQuestionItem[] = [];
  (parsed.homeAssignmentItems || []).forEach((item, idx) => {
    const normalized = normalizeItem(item, 'hw_ai', idx);
    if (normalized) homeAssignmentItems.push(normalized);
  });

  const studyPracticeItems: HomeworkQuestionItem[] = [];
  (parsed.studyPracticeItems || []).forEach((item, idx) => {
    const qText = (item.question || '').trim();
    const aText = (item.answer || '').trim();
    if (!qText || !aText || inVideoKeys.has(normQuestionKey(qText))) return;
    const qType: HomeworkQuestionItem['type'] =
      item.type === 'fill_blank'
        ? 'fill_blank'
        : item.type === 'short_qa'
          ? 'short_qa'
          : 'mcq';
    studyPracticeItems.push({
      id: `study_ai_${idx + 1}`,
      type: qType,
      subTopic: (item.subTopic || mainTopic).trim(),
      question: qText,
      ...(qType === 'mcq'
        ? {
            options:
              item.options && item.options.length >= 3
                ? item.options.slice(0, 4)
                : [aText, 'Unrelated concept', 'No effect', 'None of the above'],
          }
        : {}),
      answer: aText,
      explanation: (item.explanation || `Study Companion question for ${mainTopic}.`).trim(),
    });
  });

  return {
    mainTopic,
    subTopics: cleanSubTopics.map((s) => s.subTopic),
    overviewExplanationEn: parsed.overviewExplanationEn.trim(),
    overviewExplanationKn: parsed.overviewExplanationKn.trim(),
    overviewStudentReactionEn: parsed.overviewStudentReactionEn.trim(),
    overviewStudentReactionKn: parsed.overviewStudentReactionKn.trim(),
    introWarmupChecks: cleanIntroChecks,
    subTopicLessons: cleanSubTopics,
    lessonSummary: parsed.lessonSummary.trim(),
    vocabulary: (parsed.vocabulary || []).slice(0, 6),
    funFact: (parsed.funFact || '').trim(),
    activity: (parsed.activity || '').trim(),
    homeAssignmentItems: homeAssignmentItems.slice(0, 40),
    studyPracticeItems,
    sources,
    researchedAt: new Date().toISOString(),
  };
}
