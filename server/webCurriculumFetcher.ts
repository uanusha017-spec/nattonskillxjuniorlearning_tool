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

  const overviewSentence1 =
    mainSentences[0] ||
    `${mainTopic} is an important concept connecting core principles across ${subTopics.join(', ')}.`;
  const overviewSentence2 =
    mainSentences[1] ||
    `Today we explore ${subTopics.join(', ')} step by step so every concept is easy to visualize and remember.`;

  const overviewExplanationEn = `${overviewSentence1} ${overviewSentence2}`.trim();
  const overviewExplanationKn = `"${mainTopic}" ಪಾಠದ ಮುಖ್ಯ ಪರಿಚಯ: ${overviewSentence1}`;
  const overviewStudentReactionEn = `Aha ${params.teacherName} Teacher! So "${mainTopic}" ties together ${subTopics.slice(0, 3).join(', ')}. Let us try a quick warm-up check!`;
  const overviewStudentReactionKn = `ಓಹ್ ${params.teacherName} ಟೀಚರ್! "${mainTopic}" ಮತ್ತು ಅದರ ಉಪವಿಷಯಗಳು ಈಗ ಸ್ಪಷ್ಟವಾಗುತ್ತಿವೆ!`;

  const inVideoKeys = new Set<string>();

  const introMcq = makeMcqFromSentence(
    overviewSentence1,
    mainTopic,
    vocabTerms,
    mainTopic
  );
  const introBlankRaw = makeBlankFromSentence(overviewSentence2, subTopics[0] || mainTopic);
  const introWarmupChecks: ResearchedCheckItem[] = [
    introMcq,
    {
      type: 'fill_blank',
      question: introBlankRaw.prompt,
      answer: introBlankRaw.answer,
      explanation: overviewSentence2,
    },
  ];
  introWarmupChecks.forEach((c) => inVideoKeys.add(normKey(c.question)));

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
      return mainSentences.slice(Math.max(0, sliceStart), Math.max(0, sliceStart) + 4);
    }
    return combined;
  });

  const subTopicLessons: ResearchedSubTopicLesson[] = subTopics.map((sub, idx) => {
    const bucket = subFactBuckets[idx];
    const s1 =
      bucket[0] ||
      `${sub} plays a distinct, essential role inside ${mainTopic} by transforming inputs into clear stages.`;
    const s2 =
      bucket[1] ||
      `Observing ${sub} helps students connect scientific facts in ${mainTopic} to real-world situations.`;
    const checkSentence = bucket[2] || s1;
    const isBlank = idx % 2 === 1;
    const blankPair = makeBlankFromSentence(checkSentence, sub);
    const check: ResearchedCheckItem = isBlank
      ? {
          type: 'fill_blank',
          question: blankPair.prompt,
          answer: blankPair.answer,
          explanation: checkSentence,
        }
      : makeMcqFromSentence(checkSentence, sub, vocabTerms, mainTopic);

    inVideoKeys.add(normKey(check.question));

    return {
      subTopic: sub,
      keyword: (pickFactKeyword(s1, []) || sub).toUpperCase().slice(0, 14),
      teacherExplanationEn: `${s1} ${s2}`.slice(0, 380),
      teacherExplanationKn: `${sub}: ${s1}`,
      studentResponseEn: `${params.teacherName} Teacher, seeing how ${sub} works in "${mainTopic}" makes it so clear! Can we check a real example?`,
      studentResponseKn: `${params.teacherName} ಟೀಚರ್, "${sub}" ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ ಎಂಬುದು ಚೆನ್ನಾಗಿ ಅರ್ಥವಾಯಿತು!`,
      realWorldExampleEn:
        bucket[3] ||
        `In everyday life, you can spot ${sub} inside ${mainTopic} whenever we observe how ${s1}`,
      realWorldExampleKn: `ನಿತ್ಯ ಜೀವನದಲ್ಲಿ ${sub} ಉದಾಹರಣೆ: ${s1}`,
      inVideoCheck: check,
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

  // Distinct Study Companion questions (separate from video checks)
  const studyPracticeItems: HomeworkQuestionItem[] = [];
  subTopics.forEach((sub, idx) => {
    const sent = subFactBuckets[idx]?.[1] || mainSentences[(idx + 4) % Math.max(1, mainSentences.length)] || `${sub} is a vital component of ${mainTopic}.`;
    const blank = makeBlankFromSentence(sent, sub);
    if (!inVideoKeys.has(normKey(blank.prompt))) {
      studyPracticeItems.push({
        id: `study_web_blank_${idx + 1}`,
        type: 'fill_blank',
        subTopic: sub,
        question: `Study Practice: ${blank.prompt}`,
        answer: blank.answer,
        explanation: sent,
      });
    }
  });

  return {
    mainTopic,
    subTopics,
    overviewExplanationEn,
    overviewExplanationKn,
    overviewStudentReactionEn,
    overviewStudentReactionKn,
    introWarmupChecks,
    subTopicLessons,
    lessonSummary: `In "${mainTopic}", we learned how ${subTopics.join(', ')} work together step by step. ${mainSentences[2] || overviewSentence1}`,
    vocabulary: Array.from(vocabMap.values()).slice(0, 6),
    funFact:
      mainSentences.find((s) => /\d|percent|million|billion|only|first|largest|fastest/i.test(s)) ||
      `Discovery Fact: Exploring "${mainTopic}" connects ${subTopics.slice(0, 3).join(' and ')} to real-world phenomena around us!`,
    activity: `Hands-On Activity: Draw a labeled step-by-step diagram of "${mainTopic}" highlighting ${subTopics.join(', ')} and explain each stage aloud!`,
    homeAssignmentItems,
    studyPracticeItems,
    sources,
    researchedAt: new Date().toISOString(),
  };
}
