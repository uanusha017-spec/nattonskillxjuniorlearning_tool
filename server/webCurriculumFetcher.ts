import type {
  AgeGroup,
  GroundedResearchPayload,
  HomeworkQuestionItem,
  ResearchedCheckItem,
  ResearchedSubTopicLesson,
  ResearchSourceCitation,
  StudyVocabularyItem,
  VideoLanguage,
} from '../src/types/studio.ts';
import { sanitizeReferenceUrls } from './aiCurriculumEngine.ts';

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along', 'already', 'also',
  'although', 'always', 'among', 'around', 'because', 'before', 'being', 'below', 'between',
  'both', 'called', 'cannot', 'could', 'doing', 'during', 'each', 'either', 'enough', 'every',
  'first', 'found', 'from', 'further', 'having', 'hence', 'however', 'including', 'inside',
  'instead', 'into', 'known', 'large', 'later', 'likely', 'makes', 'many', 'might', 'more',
  'most', 'must', 'nearly', 'never', 'often', 'other', 'others', 'outside', 'over', 'part',
  'place', 'process', 'quite', 'rather', 'really', 'several', 'should', 'since', 'small',
  'some', 'something', 'sometimes', 'still', 'such', 'system', 'takes', 'than', 'that', 'their',
  'them', 'then', 'there', 'these', 'they', 'thing', 'things', 'this', 'those', 'though',
  'through', 'thus', 'together', 'toward', 'under', 'until', 'using', 'very', 'water', 'well',
  'were', 'what', 'when', 'where', 'which', 'while', 'with', 'within', 'without', 'would',
]);

interface WikiArticleData {
  title: string;
  url: string;
  extract: string;
}

function normKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCleanSentences(rawText: string, maxCount = 45): string[] {
  const cleaned = rawText
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const rawSentences = cleaned.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (trimmed.length < 36 || trimmed.length > 260) continue;
    if (/^(see also|references|external links|further reading|notes)/i.test(trimmed)) continue;
    const k = normKey(trimmed).slice(0, 48);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(trimmed);
    if (out.length >= maxCount) break;
  }
  return out;
}

function pickFactKeyword(sentence: string, avoidTerms: string[]): string | null {
  const avoid = new Set(avoidTerms.map((t) => t.toLowerCase()));
  const words = sentence
    .replace(/[^a-zA-Z0-9\-\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 5 && w.length <= 20 && !STOP_WORDS.has(w.toLowerCase()));

  // Prefer mid-sentence technical/capitalized or longer nouns
  const ranked = words
    .filter((w) => !avoid.has(w.toLowerCase()) && !/^\d+$/.test(w))
    .sort((a, b) => b.length - a.length);

  return ranked[0] || null;
}

function makeBlankFromSentence(sentence: string, fallbackTerm: string): { prompt: string; answer: string } {
  const answer = pickFactKeyword(sentence, []) || fallbackTerm;
  const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const replaced = sentence.replace(new RegExp(`\\b${escaped}\\b`, 'i'), '_____');
  if (replaced !== sentence && replaced.includes('_____')) {
    return { prompt: replaced, answer };
  }
  return {
    prompt: `According to our lesson facts, "${fallbackTerm}" directly relates to: ${sentence.replace(/\.$/, '')} (Key term: _____).`,
    answer: fallbackTerm,
  };
}

function makeMcqFromSentence(
  sentence: string,
  subTopic: string,
  allTerms: string[],
  mainTopic: string
): ResearchedCheckItem {
  const keyTerm = pickFactKeyword(sentence, []) || subTopic;
  const escaped = keyTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const masked = sentence.replace(new RegExp(`\\b${escaped}\\b`, 'i'), '_____');
  const question =
    masked !== sentence && masked.includes('_____')
      ? `Which term completes this verified fact about ${subTopic}? "${masked}"`
      : `Which statement accurately explains "${subTopic}" inside ${mainTopic}?`;

  const correctAnswer = masked.includes('_____') ? keyTerm : sentence;
  const poolDistractors = allTerms.filter(
    (t) => t.toLowerCase() !== correctAnswer.toLowerCase() && t.length >= 4
  );
  const fallbackDistractors = masked.includes('_____')
    ? ['Gravity pull', 'Digital pixel', 'Static magnet', 'Random noise']
    : [
        `${subTopic} only happens inside outer space vacuums.`,
        `${subTopic} is an unrelated historical date with no mechanism.`,
        `Nothing changes or interacts during ${subTopic}.`,
      ];

  const chosenDistractors: string[] = [];
  for (const cand of [...poolDistractors, ...fallbackDistractors]) {
    if (
      cand.toLowerCase() !== correctAnswer.toLowerCase() &&
      !chosenDistractors.some((d) => d.toLowerCase() === cand.toLowerCase())
    ) {
      chosenDistractors.push(cand);
    }
    if (chosenDistractors.length >= 3) break;
  }

  return {
    type: 'mcq',
    question,
    options: [correctAnswer, ...chosenDistractors].slice(0, 4),
    answer: correctAnswer,
    explanation: sentence,
  };
}

async function fetchWikipediaArticle(query: string): Promise<WikiArticleData | null> {
  const cleanQ = query.trim();
  if (!cleanQ) return null;

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQ
    )}&srlimit=1&format=json&utf8=1`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'NattonSkillXJunior/1.0 (Educational Studio)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const topTitle = searchJson.query?.search?.[0]?.title?.trim();
    if (!topTitle) return null;

    const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url&explaintext=1&exchars=5500&titles=${encodeURIComponent(
      topTitle
    )}&format=json&utf8=1`;
    const extractRes = await fetch(extractUrl, {
      headers: { 'User-Agent': 'NattonSkillXJunior/1.0 (Educational Studio)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!extractRes.ok) return null;
    const extractJson = (await extractRes.json()) as {
      query?: { pages?: Record<string, { title?: string; extract?: string; fullurl?: string }> };
    };
    const pages = Object.values(extractJson.query?.pages || {});
    const page = pages[0];
    if (!page?.extract?.trim()) return null;

    return {
      title: page.title || topTitle,
      url:
        page.fullurl ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`,
      extract: page.extract.trim(),
    };
  } catch {
    return null;
  }
}

async function fetchReferenceUrlCitation(rawUrl: string): Promise<{
  citation: ResearchSourceCitation;
  snippet?: string;
} | null> {
  try {
    const parsed = new URL(rawUrl);
    if (/(youtube\.com|youtu\.be)$/i.test(parsed.hostname.replace(/^www\./, ''))) {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`;
      const res = await fetch(oembedUrl, {
        headers: { 'User-Agent': 'NattonSkillXJunior/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const info = (await res.json()) as { title?: string; author_name?: string };
        return {
          citation: {
            url: rawUrl,
            title: info.title
              ? `YouTube: ${info.title}${info.author_name ? ` (${info.author_name})` : ''}`
              : rawUrl,
          },
          snippet: info.title ? `Video resource "${info.title}" by ${info.author_name || 'Educator'}.` : undefined,
        };
      }
    }
    return {
      citation: {
        url: rawUrl,
        title: parsed.hostname.replace(/^www\./, ''),
      },
    };
  } catch {
    return null;
  }
}

export async function fetchWebGroundedResearch(params: {
  mainTopic: string;
  subTopics: string[];
  ageGroup: AgeGroup;
  language: VideoLanguage;
  teacherName: string;
  studentName: string;
  referenceUrls?: string[];
  sourceText?: string;
}): Promise<GroundedResearchPayload> {
  const mainTopic = params.mainTopic.trim();
  const subTopics =
    params.subTopics.length > 0
      ? params.subTopics
      : [`Introduction to ${mainTopic}`, `How ${mainTopic} Works`, `Real-World Uses of ${mainTopic}`];

  const safeUrls = sanitizeReferenceUrls(params.referenceUrls);

  const [mainWiki, subWikis, refInfos] = await Promise.all([
    fetchWikipediaArticle(mainTopic),
    Promise.all(subTopics.slice(0, 6).map((sub) => fetchWikipediaArticle(`${sub} ${mainTopic}`))),
    Promise.all(safeUrls.map((u) => fetchReferenceUrlCitation(u))),
  ]);

  const sources: ResearchSourceCitation[] = [];
  const seenUrls = new Set<string>();
  const addSource = (cit: ResearchSourceCitation | null | undefined) => {
    if (!cit?.url || seenUrls.has(cit.url)) return;
    seenUrls.add(cit.url);
    sources.push(cit);
  };

  if (mainWiki) addSource({ title: `Wikipedia: ${mainWiki.title}`, url: mainWiki.url });
  subWikis.forEach((w) => {
    if (w) addSource({ title: `Wikipedia: ${w.title}`, url: w.url });
  });
  refInfos.forEach((r) => addSource(r?.citation));

  const mainSentences = splitCleanSentences(
    [mainWiki?.extract || '', params.sourceText || '', ...refInfos.map((r) => r?.snippet || '')]
      .filter(Boolean)
      .join(' '),
    45
  );

  // Extract vocabulary terms across the gathered facts
  const vocabTerms: string[] = [];
  const vocabMap = new Map<string, StudyVocabularyItem>();
  for (const s of mainSentences) {
    const term = pickFactKeyword(s, [mainTopic]);
    if (term && !vocabMap.has(term.toLowerCase())) {
      vocabTerms.push(term);
      vocabMap.set(term.toLowerCase(), {
        term: term.charAt(0).toUpperCase() + term.slice(1),
        meaning: s.length > 150 ? `${s.slice(0, 146).replace(/\s+\S*$/, '')}.` : s,
      });
    }
    if (vocabMap.size >= 8) break;
  }

  const topicDefinitionEn =
    mainSentences[0] ||
    `${mainTopic} is a foundational concept that explains how ${subTopics.join(', ')} work together in nature, science, and daily life.`;
  const topicDefinitionKn = `"${mainTopic}" ಎಂದರೆ ${subTopics.slice(0, 3).join(', ')} ಹೇಗೆ ಒಟ್ಟಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತವೆ ಎಂಬುದನ್ನು ವಿವರಿಸುವ ಮುಖ್ಯ ಪರಿಕಲ್ಪನೆ.`;
  const overviewSentence2 =
    mainSentences[1] ||
    `Today we explore ${subTopics.join(', ')} with clear definitions, step-by-step mechanisms, everyday examples, and real-world applications.`;

  const overviewExplanationEn = `${topicDefinitionEn} ${overviewSentence2}`.trim();
  const overviewExplanationKn = `"${mainTopic}" ಪಾಠದ ಪರಿಚಯ: ${topicDefinitionEn}`;
  const overviewStudentReactionEn = `Aha ${params.teacherName} Teacher! Knowing the clear meaning of "${mainTopic}" helps a lot—let us dive into definitions and real examples for ${subTopics.slice(0, 3).join(', ')}!`;
  const overviewStudentReactionKn = `ಓಹ್ ${params.teacherName} ಟೀಚರ್! "${mainTopic}" ಮತ್ತು ಅದರ ಉಪವಿಷಯಗಳ ವ್ಯಾಖ್ಯಾನ ಹಾಗೂ ಉದಾಹರಣೆಗಳನ್ನು ನೋಡಲು ನಾನು ಉತ್ಸುಕನಾಗಿದ್ದೇನೆ!`;

  const inVideoKeys = new Set<string>();

  const subFactBuckets: string[][] = subTopics.map((sub, idx) => {
    const wikiSentences = splitCleanSentences(subWikis[idx]?.extract || '', 24);
    const matchingMain = mainSentences.filter((s) =>
      sub
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.length >= 4 && s.toLowerCase().includes(w))
    );
    const combined = [...wikiSentences, ...matchingMain];
    if (combined.length === 0) {
      const sliceStart = Math.min(mainSentences.length - 1, 2 + idx * 3);
      return mainSentences.slice(Math.max(0, sliceStart), Math.max(0, sliceStart) + 5);
    }
    return combined;
  });

  const subTopicLessons: ResearchedSubTopicLesson[] = subTopics.map((sub, idx) => {
    const bucket = subFactBuckets[idx];
    const defSent =
      bucket[0] ||
      `${sub} refers to the core stage in ${mainTopic} that defines how key inputs transform into clear results.`;
    const mechSent =
      bucket[1] ||
      `Step by step, ${sub} follows clear rules inside ${mainTopic} so every stage builds smoothly on the previous one.`;
    const followSent =
      bucket[2] ||
      `Remember the key clue of ${sub}: small changes in how it starts directly shape the final outcome in ${mainTopic}.`;
    const ex1Sent =
      bucket[3] ||
      `Example 1: Around home and school, you can observe ${sub} whenever ${defSent}`;
    const ex2Sent =
      bucket[4] ||
      `Example 2: Scientists and students also spot ${sub} in action during everyday projects connecting ${mainTopic} with real measurements.`;

    return {
      subTopic: sub,
      keyword: (pickFactKeyword(defSent, []) || sub).toUpperCase().slice(0, 14),
      definitionEn: defSent.slice(0, 260),
      definitionKn: `${sub} ವ್ಯಾಖ್ಯಾನ: ${defSent}`,
      teacherExplanationEn: `${mechSent} ${followSent}`.slice(0, 380),
      teacherExplanationKn: `${sub} ವಿವರಣೆ: ${mechSent}`,
      howItWorksEn: followSent.slice(0, 260),
      howItWorksKn: followSent,
      studentResponseEn: `${params.teacherName} Teacher, seeing how ${sub} works step by step makes it so clear! Can you show us real-world examples of ${sub}?`,
      studentResponseKn: `${params.teacherName} ಟೀಚರ್, "${sub}" ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ ಎಂಬುದು ಚೆನ್ನಾಗಿ ಅರ್ಥವಾಯಿತು! ನಿಜ ಜೀವನದ ಉದಾಹರಣೆಗಳನ್ನು ನೋಡೋಣ!`,
      realWorldExampleEn: ex1Sent.slice(0, 300),
      realWorldExampleKn: `ಉದಾಹರಣೆ 1 (${sub}): ${ex1Sent}`,
      secondExampleEn: ex2Sent.slice(0, 300),
      secondExampleKn: `ಉದಾಹರಣೆ 2 (${sub}): ${ex2Sent}`,
    };
  });

  // Build 26+ DISTINCT Home Assignment items from unused researched sentences & cross-subtopic questions
  const homeAssignmentItems: HomeworkQuestionItem[] = [];
  const seenHw = new Set<string>(inVideoKeys);
  const addHw = (item: HomeworkQuestionItem) => {
    if (homeAssignmentItems.length >= 36) return;
    const k = normKey(item.question);
    if (!k || seenHw.has(k)) return;
    seenHw.add(k);
    homeAssignmentItems.push(item);
  };

  const allPoolSentences = [
    ...mainSentences.slice(2),
    ...subFactBuckets.flat(),
  ].filter(Boolean);

  for (let i = 0; i < allPoolSentences.length && homeAssignmentItems.length < 28; i++) {
    const sent = allPoolSentences[i];
    const sub = subTopics[i % subTopics.length];
    const mode = i % 3;
    if (mode === 0) {
      const mcq = makeMcqFromSentence(sent, sub, vocabTerms, mainTopic);
      addHw({
        id: `hw_web_mcq_${i + 1}`,
        type: 'mcq',
        subTopic: sub,
        question: mcq.question,
        options: mcq.options,
        answer: mcq.answer,
        explanation: mcq.explanation,
      });
    } else if (mode === 1) {
      const blank = makeBlankFromSentence(sent, sub);
      addHw({
        id: `hw_web_blank_${i + 1}`,
        type: 'fill_blank',
        subTopic: sub,
        question: blank.prompt,
        answer: blank.answer,
        explanation: sent,
      });
    } else {
      const term = pickFactKeyword(sent, []) || sub;
      addHw({
        id: `hw_web_qa_${i + 1}`,
        type: 'short_qa',
        subTopic: sub,
        question: `Explain the importance of "${term}" in "${sub}" (${mainTopic}) using facts from our lesson.`,
        answer: sent,
        explanation: `Grounded in researched lesson facts for ${sub}.`,
      });
    }
  }

  // Distinct Study Companion / PPT questions (more Quizzes + Fill-in-the-Blanks + Short Q&As)
  const studyPracticeItems: HomeworkQuestionItem[] = [];
  const seenStudy = new Set<string>(seenHw);
  const addStudy = (item: HomeworkQuestionItem) => {
    if (studyPracticeItems.length >= 14) return;
    const k = normKey(item.question);
    if (!k || seenStudy.has(k)) return;
    seenStudy.add(k);
    studyPracticeItems.push(item);
  };

  subTopics.forEach((sub, idx) => {
    const bucket = subFactBuckets[idx] || [];
    const s1 = bucket[0] || mainSentences[(idx * 2 + 1) % Math.max(1, mainSentences.length)] || `${sub} is a vital step inside ${mainTopic}.`;
    const s2 = bucket[2] || mainSentences[(idx * 2 + 3) % Math.max(1, mainSentences.length)] || `Observing ${sub} helps students connect rules with everyday examples in ${mainTopic}.`;

    const mcq = makeMcqFromSentence(s1, sub, vocabTerms, mainTopic);
    addStudy({
      id: `study_web_mcq_${idx + 1}`,
      type: 'mcq',
      subTopic: sub,
      question: `PPT Quiz: ${mcq.question}`,
      options: mcq.options,
      answer: mcq.answer,
      explanation: mcq.explanation,
    });

    const blank = makeBlankFromSentence(s2, sub);
    addStudy({
      id: `study_web_blank_${idx + 1}`,
      type: 'fill_blank',
      subTopic: sub,
      question: `PPT Blank: ${blank.prompt}`,
      answer: blank.answer,
      explanation: s2,
    });
  });

  // Top up to at least 5 MCQs and 5 Fill-in-the-Blanks if fewer sub-topics were provided
  let roundIdx = 0;
  while (studyPracticeItems.filter((i) => i.type === 'mcq').length < 5 && roundIdx < 8) {
    const sub = subTopics[roundIdx % subTopics.length];
    const sent = allPoolSentences[(roundIdx + 7) % Math.max(1, allPoolSentences.length)] || `${sub} connects real examples inside ${mainTopic}.`;
    const mcq = makeMcqFromSentence(sent, sub, vocabTerms, mainTopic);
    addStudy({
      id: `study_web_mcq_extra_${roundIdx + 1}`,
      type: 'mcq',
      subTopic: sub,
      question: `Concept Check #${roundIdx + 1}: ${mcq.question}`,
      options: mcq.options,
      answer: mcq.answer,
      explanation: mcq.explanation,
    });
    roundIdx += 1;
  }

  let blankRoundIdx = 0;
  while (studyPracticeItems.filter((i) => i.type === 'fill_blank').length < 5 && blankRoundIdx < 8) {
    const sub = subTopics[blankRoundIdx % subTopics.length];
    const sent = allPoolSentences[(blankRoundIdx + 11) % Math.max(1, allPoolSentences.length)] || `${sub} shows how ${mainTopic} works clearly.`;
    const blank = makeBlankFromSentence(sent, sub);
    addStudy({
      id: `study_web_blank_extra_${blankRoundIdx + 1}`,
      type: 'fill_blank',
      subTopic: sub,
      question: `Concept Blank #${blankRoundIdx + 1}: ${blank.prompt}`,
      answer: blank.answer,
      explanation: sent,
    });
    blankRoundIdx += 1;
  }

  subTopics.slice(0, 3).forEach((sub, idx) => {
    addStudy({
      id: `study_web_qa_${idx + 1}`,
      type: 'short_qa',
      subTopic: sub,
      question: `Give one everyday example demonstrating "${sub}" in "${mainTopic}".`,
      answer: subTopicLessons[idx]?.realWorldExampleEn || `${sub} can be spotted directly in daily observations related to ${mainTopic}.`,
      explanation: `Applies the core definition of ${sub} to real life.`,
    });
  });

  const introExamples = [
    subTopicLessons[0]?.realWorldExampleEn || `Around home, ${mainTopic} can be seen directly in action through ${subTopics[0] || mainTopic}.`,
    subTopicLessons[1]?.realWorldExampleEn || subTopicLessons[0]?.secondExampleEn || `In school science and daily tools, ${subTopics[1] || mainTopic} shows how ${mainTopic} works cleanly step by step.`,
  ];

  const funFactText =
    mainSentences.find((s) => /\d|percent|million|billion|only|first|largest|fastest/i.test(s)) ||
    `Discovery Fact: Exploring "${mainTopic}" connects ${subTopics.slice(0, 3).join(' and ')} to real-world phenomena around us!`;
  const applicationsText =
    mainSentences[mainSentences.length - 1] ||
    `In science, engineering, and daily life, understanding ${mainTopic} helps people solve real problems using ${subTopics.join(', ')}.`;
  const memoryTipText = `Memory Tip: Remember ${mainTopic} in 3 steps — Definition (${subTopics[0] || mainTopic}), How It Works, and Real-Life Examples!`;

  return {
    mainTopic,
    subTopics,
    topicDefinitionEn,
    topicDefinitionKn,
    introExamples,
    overviewExplanationEn,
    overviewExplanationKn,
    overviewStudentReactionEn,
    overviewStudentReactionKn,
    subTopicLessons,
    applicationsEn: applicationsText,
    applicationsKn: `${mainTopic} ನ ಪ್ರಮುಖ ಉಪಯೋಗಗಳು: ${subTopics.join(', ')}.`,
    memoryTipEn: memoryTipText,
    memoryTipKn: `ನೆನಪಿಡುವ ಸುಲಭ ಉಪಾಯ: ಮೊದಲು ವ್ಯಾಖ್ಯಾನ, ನಂತರ ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ, ಮತ್ತು ನಿಜ ಜೀವನದ ಉದಾಹರಣೆಗಳನ್ನು ನೆನಪಿಡಿ.`,
    lessonSummary: `In "${mainTopic}", we learned clear definitions, step-by-step explanations, and real examples for ${subTopics.join(', ')}. ${mainSentences[2] || topicDefinitionEn}`,
    vocabulary: Array.from(vocabMap.values()).slice(0, 6),
    funFact: funFactText,
    activity: `Hands-On Activity: Draw a labeled step-by-step diagram of "${mainTopic}" highlighting ${subTopics.join(', ')} and explain each stage aloud!`,
    homeAssignmentItems,
    studyPracticeItems,
    sources,
    researchedAt: new Date().toISOString(),
  };
}
