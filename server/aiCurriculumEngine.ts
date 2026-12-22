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
    `1) Formal, student-friendly DEFINITION of "${mainTopic}" plus why it matters in everyday life.`,
    `2) Clear DEFINITION, step-by-step working mechanism, and at least TWO real-world examples for EACH sub-topic (${subTopics.join(', ')}).`,
    `3) Real-world applications, interesting fun facts, memory tricks, and key vocabulary terms.`,
    `4) 26–32 distinct educational facts that can support Home Assignment practice questions after the lesson.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const researchInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: researchPrompt,
    system_instruction:
      'You are an expert curriculum researcher. Use Google Search grounding to retrieve accurate, verifiable definitions, step-by-step explanations, and multiple concrete examples tailored to students.',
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

  // Step 2: Convert Researched Facts into Rich Definition + Deep Explanation + Multiple Examples Script + Separate Home Assignment Q&As
  const structuredSchema = {
    type: 'object',
    properties: {
      topicDefinitionEn: {
        type: 'string',
        description:
          'Crisp, clear textbook-style Definition of the Main Topic in 1-2 age-appropriate sentences.',
      },
      topicDefinitionKn: {
        type: 'string',
        description: 'Natural Kannada definition of the Main Topic.',
      },
      introExamples: {
        type: 'array',
        description:
          '2 simple, relatable everyday examples included right in the opening topic introduction so children understand the big idea immediately.',
        items: { type: 'string' },
      },
      overviewExplanationEn: {
        type: 'string',
        description:
          '2-3 warm explanatory sentences elaborating on the Main Topic meaning, why it matters, and introducing the Sub-Topics (no quiz questions).',
      },
      overviewExplanationKn: {
        type: 'string',
        description: 'Natural Kannada explanation of the Main Topic overview.',
      },
      overviewStudentReactionEn: {
        type: 'string',
        description: '1-2 curious student sentences asking how the topic appears in daily life.',
      },
      overviewStudentReactionKn: {
        type: 'string',
        description: 'Natural Kannada translation of the student reaction.',
      },
      subTopicLessons: {
        type: 'array',
        description: 'One rich, multi-part teaching module for EVERY requested sub-topic.',
        items: {
          type: 'object',
          properties: {
            subTopic: { type: 'string' },
            keyword: { type: 'string', description: '1-2 uppercase keyword words for chalkboard' },
            definitionEn: {
              type: 'string',
              description: 'Clear 1-2 sentence formal Definition of this specific sub-topic.',
            },
            definitionKn: { type: 'string' },
            teacherExplanationEn: {
              type: 'string',
              description:
                'Detailed, factual 2-3 sentence step-by-step explanation showing how this sub-topic works and why it happens.',
            },
            teacherExplanationKn: { type: 'string' },
            howItWorksEn: {
              type: 'string',
              description: 'Concise Teacher follow-up clarifying cause-and-effect or key rule.',
            },
            howItWorksKn: { type: 'string' },
            studentResponseEn: {
              type: 'string',
              description: 'Insightful 1-2 sentence student follow-up question or aha reaction about this sub-topic (not a quiz).',
            },
            studentResponseKn: { type: 'string' },
            realWorldExampleEn: {
              type: 'string',
              description: 'First vivid, concrete everyday example showing this sub-topic in action.',
            },
            realWorldExampleKn: { type: 'string' },
            secondExampleEn: {
              type: 'string',
              description: 'Second distinct, relatable school/home/nature example demonstrating the same sub-topic.',
            },
            secondExampleKn: { type: 'string' },
          },
          required: [
            'subTopic',
            'keyword',
            'definitionEn',
            'definitionKn',
            'teacherExplanationEn',
            'teacherExplanationKn',
            'howItWorksEn',
            'howItWorksKn',
            'studentResponseEn',
            'studentResponseKn',
            'realWorldExampleEn',
            'realWorldExampleKn',
            'secondExampleEn',
            'secondExampleKn',
          ],
        },
      },
      applicationsEn: {
        type: 'string',
        description:
          '2-3 rich sentences showing real-life applications, careers, science/tech uses, and extra fascinating insights of the topic.',
      },
      applicationsKn: { type: 'string' },
      memoryTipEn: {
        type: 'string',
        description: 'Easy memory trick or key takeaway summarizing how to remember the core concepts.',
      },
      memoryTipKn: { type: 'string' },
      lessonSummary: {
        type: 'string',
        description: 'Complete 2-3 sentence summary synthesizing definitions, mechanisms, and examples from the whole chapter.',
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
          '26 distinct questions and answers saved for AFTER the video in the Admin Panel Home Assignment (10 mcq, 10 fill_blank, 6 short_qa).',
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
          '12 to 15 additional distinct practice questions (5-6 mcq, 5-6 fill_blank, 2-3 short_qa) for the Study Companion PPTX/PDF and PPT-to-video checkpoints, different from homeAssignmentItems.',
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
      'topicDefinitionEn',
      'topicDefinitionKn',
      'introExamples',
      'overviewExplanationEn',
      'overviewExplanationKn',
      'overviewStudentReactionEn',
      'overviewStudentReactionKn',
      'subTopicLessons',
      'applicationsEn',
      'applicationsKn',
      'memoryTipEn',
      'memoryTipKn',
      'lessonSummary',
      'vocabulary',
      'funFact',
      'activity',
      'homeAssignmentItems',
      'studyPracticeItems',
    ],
  };

  const scriptPrompt = [
    `Convert these Google-researched curriculum notes into an inspiring BYJU'S-style Teacher (${params.teacherName}) + Student (${params.studentName}) classroom lesson script and separate post-video Home Assignment.`,
    `Main Topic: "${mainTopic}"`,
    `Sub-Topics (MUST cover ALL of these with Definition + Step-by-Step Explanation + 2 Examples each): ${subTopics.join(' | ')}`,
    `Age Group: ${params.ageGroup} | Language: ${params.language}`,
    `\nSTRICT PEDAGOGICAL RULES:`,
    `1. NO DIRECT QUIZ QUESTIONS IN THE VIDEO SCRIPT: Do NOT put MCQ quizzes or fill-in-the-blank tests inside topic explanations, overview, or subTopicLessons! The video must focus 100% on rich teaching: Clear Definition, Detailed Step-by-Step Explanation, Visual Mental Model, TWO Everyday Examples per sub-topic, Key Terms, Memory Tricks, Real-World Applications, and Fun Facts.`,
    `2. Main Topic Definition & Intro Examples ("topicDefinitionEn", "introExamples", "overviewExplanationEn"): Start with a crystal-clear Definition of "${mainTopic}", add 2 relatable everyday examples children immediately recognize in "introExamples", and preview every sub-topic clearly.`,
    `3. Sub-Topic Lessons ("subTopicLessons"): For EACH sub-topic, provide a clear Definition ("definitionEn"), detailed working explanation ("teacherExplanationEn"), clarifying follow-up ("howItWorksEn"), curious student connection ("studentResponseEn"), and TWO distinct concrete examples ("realWorldExampleEn" and "secondExampleEn").`,
    `4. Extra Video Content ("applicationsEn", "memoryTipEn", "vocabulary", "funFact"): Provide rich applications, memory tricks, and surprising facts so the video goes far beyond surface notes.`,
    `5. Study PPT Quizzes & Fill-in-the-Blanks ("studyPracticeItems"): Generate 12-15 distinct interactive study items (5-6 "mcq" with 4 options, 5-6 "fill_blank" with "_____", and 2-3 "short_qa") covering every sub-topic for the PPT presentation and PPT-to-Video checks.`,
    `6. Post-Video Home Assignment ("homeAssignmentItems"): Put ALL 26+ separate assignment questions here (10 "mcq" with 4 options, 10 "fill_blank" containing "_____", and 6 "short_qa") distinct from studyPracticeItems.`,
    `\nRESEARCH NOTES FROM GOOGLE / WEB SOURCES:\n${researchNotes.slice(0, 12000)}`,
  ].join('\n');

  const jsonInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: scriptPrompt,
    system_instruction:
      'You are an interactive K-12 curriculum author. Output valid JSON strictly matching the schema. Emphasize clear definitions, step-by-step explanations, and multiple concrete examples inside the video lesson, keeping separate quiz/fill-blank sets for studyPracticeItems vs homeAssignmentItems.',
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
    topicDefinitionEn: string;
    topicDefinitionKn: string;
    introExamples?: string[];
    overviewExplanationEn: string;
    overviewExplanationKn: string;
    overviewStudentReactionEn: string;
    overviewStudentReactionKn: string;
    subTopicLessons: Array<{
      subTopic: string;
      keyword: string;
      definitionEn: string;
      definitionKn: string;
      teacherExplanationEn: string;
      teacherExplanationKn: string;
      howItWorksEn: string;
      howItWorksKn: string;
      studentResponseEn: string;
      studentResponseKn: string;
      realWorldExampleEn: string;
      realWorldExampleKn: string;
      secondExampleEn: string;
      secondExampleKn: string;
    }>;
    applicationsEn: string;
    applicationsKn: string;
    memoryTipEn: string;
    memoryTipKn: string;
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

  const inVideoKeys = new Set<string>();

  const cleanSubTopics: ResearchedSubTopicLesson[] = (parsed.subTopicLessons || []).map((mod, idx) => ({
    subTopic: (mod.subTopic || subTopics[idx] || `Concept ${idx + 1}`).trim(),
    keyword: (mod.keyword || 'CONCEPT').toUpperCase().slice(0, 14),
    definitionEn: (mod.definitionEn || '').trim(),
    definitionKn: (mod.definitionKn || '').trim(),
    teacherExplanationEn: mod.teacherExplanationEn.trim(),
    teacherExplanationKn: mod.teacherExplanationKn.trim(),
    howItWorksEn: (mod.howItWorksEn || '').trim(),
    howItWorksKn: (mod.howItWorksKn || '').trim(),
    studentResponseEn: mod.studentResponseEn.trim(),
    studentResponseKn: mod.studentResponseKn.trim(),
    realWorldExampleEn: mod.realWorldExampleEn.trim(),
    realWorldExampleKn: mod.realWorldExampleKn.trim(),
    secondExampleEn: (mod.secondExampleEn || '').trim(),
    secondExampleKn: (mod.secondExampleKn || '').trim(),
  }));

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
    topicDefinitionEn: (parsed.topicDefinitionEn || '').trim(),
    topicDefinitionKn: (parsed.topicDefinitionKn || '').trim(),
    introExamples: (parsed.introExamples || []).map((ex) => ex.trim()).filter(Boolean).slice(0, 3),
    overviewExplanationEn: parsed.overviewExplanationEn.trim(),
    overviewExplanationKn: parsed.overviewExplanationKn.trim(),
    overviewStudentReactionEn: parsed.overviewStudentReactionEn.trim(),
    overviewStudentReactionKn: parsed.overviewStudentReactionKn.trim(),
    subTopicLessons: cleanSubTopics,
    applicationsEn: (parsed.applicationsEn || '').trim(),
    applicationsKn: (parsed.applicationsKn || '').trim(),
    memoryTipEn: (parsed.memoryTipEn || '').trim(),
    memoryTipKn: (parsed.memoryTipKn || '').trim(),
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
