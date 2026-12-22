import type {
  CharacterProfile,
  MouthAnchor,
  SceneItem,
  SceneSectionType,
} from '../types/studio.ts';

export type MascotKey = 'chiku' | 'anaya' | 'ajji' | 'custom';
export type MascotPose = 'stand' | 'wave' | 'point' | 'frame' | 'run' | 'box' | 'jump';
export type ChikuEmotion =
  | 'happy'
  | 'question'
  | 'loading'
  | 'oops'
  | 'check'
  | 'thinking'
  | 'surprised'
  | 'idea';

export interface ChalkboardStepNode {
  badge: string;
  heading: string;
  detail: string;
}

export interface ChalkboardSlideData {
  headerTag: string;
  boardTitle: string;
  diagramMode: 'flow' | 'steps' | 'story' | 'quiz';
  nodes: ChalkboardStepNode[];
  takeawayLine: string;
  answerRevealed?: boolean;
}

export interface MascotPairSelection {
  primaryId: string;
  secondaryId: string;
  teacherName: string;
  studentName: string;
  matchReason: string;
}

export function selectTeacherStudentMascotPair(
  mainTopic: string,
  subTopics: string[] = [],
  ageGroup?: string
): MascotPairSelection {
  const combined = `${mainTopic} ${subTopics.join(' ')}`.toLowerCase();

  const isTechOrAi =
    /\b(ai|artificial intelligence|machine learning|neural|robot|robotics|code|coding|program|python|scratch|algorithm|loop|computer|software|hardware|internet|wifi|network|data|cyber|digital|automation|sensor|electronic|circuit|space tech|satellite|rocket|math puzzle|logic gate)\b/i.test(
      combined
    );

  if (isTechOrAi) {
    return {
      primaryId: 'char-chiku-mascot',
      secondaryId: 'char-anaya-girl',
      teacherName: 'Chiku (Teacher)',
      studentName: 'Anaya (Student)',
      matchReason: 'Matched AI & Tech Mentor Chiku as Teacher with Anaya as Curious Student.',
    };
  }

  void ageGroup;
  return {
    primaryId: 'char-ajji-grandma',
    secondaryId: 'char-anaya-girl',
    teacherName: 'Ajji (Teacher)',
    studentName: 'Anaya (Student)',
    matchReason: 'Matched Storyteller Teacher Ajji with Anaya for Science, Math & Concept Discovery.',
  };
}

const LEGACY_CHAR_MAP: Record<string, string> = {
  'char-junior-mascot': 'char-chiku-mascot',
  'char-junior-bot': 'char-chiku-mascot',
  'char-aarav-coder': 'char-anaya-girl',
  'char-ananya-scientist': 'char-anaya-girl',
  'char-mentor-maya': 'char-ajji-grandma',
};

export function normalizeCharacterId(id: string | undefined): string {
  if (!id) return 'char-chiku-mascot';
  return LEGACY_CHAR_MAP[id] || id;
}

export function detectMascotKey(char: Partial<CharacterProfile> | undefined): MascotKey {
  if (!char) return 'chiku';
  const id = normalizeCharacterId(char.id).toLowerCase();
  const name = (char.name || '').toLowerCase();
  const ref = (char.referenceImage || '').toLowerCase();

  if (id.includes('anaya') || name.includes('anaya') || ref.includes('anaya') || ref.includes('schoolgirl')) {
    return 'anaya';
  }
  if (id.includes('ajji') || name.includes('ajji') || ref.includes('ajji') || ref.includes('grandmother') || ref.includes('maroon_sar')) {
    return 'ajji';
  }
  if (id.includes('chiku') || name.includes('chiku') || ref.includes('chiku') || char.roleType === 'Friendly AI Robot' || char.isMascot) {
    return 'chiku';
  }
  return 'custom';
}

export function resolveEnvironmentUrl(url: string | undefined): string {
  if (!url) return '/assets/aistudio/Colorful_Sunlit_Classroom_Scene_e6f5400a.png';
  if (url.includes('env_future_classroom') || url.includes('env_coding_lab')) {
    return '/assets/aistudio/Colorful_Sunlit_Classroom_Scene_e6f5400a.png';
  }
  return url;
}

export function getPoseForSection(sectionType: SceneSectionType, sceneOrder: number): MascotPose {
  switch (sectionType) {
    case 'Hook':
      return 'wave';
    case 'Introduction':
      return 'point';
    case 'Main Concept':
      return sceneOrder % 2 === 1 ? 'point' : 'box';
    case 'Real-World Example':
      return 'frame';
    case 'Interactive Question':
      return 'wave';
    case 'Conclusion':
      return 'point';
    case 'Call to Action':
      return 'jump';
    default:
      return 'point';
  }
}

export function getSecondaryPoseForSection(
  sectionType: SceneSectionType,
  sceneOrder: number
): MascotPose {
  switch (sectionType) {
    case 'Hook':
      return 'wave';
    case 'Introduction':
      return 'stand';
    case 'Main Concept':
      return sceneOrder % 2 === 1 ? 'box' : 'point';
    case 'Real-World Example':
      return 'frame';
    case 'Interactive Question':
      return 'jump';
    case 'Conclusion':
      return 'wave';
    case 'Call to Action':
      return 'jump';
    default:
      return 'stand';
  }
}

export function getChikuEmotionForSection(sectionType: SceneSectionType): ChikuEmotion {
  switch (sectionType) {
    case 'Hook':
      return 'question';
    case 'Introduction':
      return 'happy';
    case 'Main Concept':
      return 'idea';
    case 'Real-World Example':
      return 'check';
    case 'Interactive Question':
      return 'thinking';
    case 'Conclusion':
    case 'Call to Action':
    default:
      return 'happy';
  }
}

export function getChikuEmotionAssetUrl(emotion: ChikuEmotion): string {
  return `/assets/mascot/chiku_emo_${emotion}.png`;
}

export function getChikuFaceExpressionUrl(
  viseme: 'smile' | 'closed' | 'mid_e' | 'round_o' | 'wide_ah'
): string {
  if (viseme === 'round_o') return '/assets/mascot/chiku_face_round_o.png';
  if (viseme === 'wide_ah') return '/assets/mascot/chiku_face_wide_ah.png';
  if (viseme === 'mid_e') return '/assets/mascot/chiku_face_mid_e.png';
  return '/assets/mascot/chiku_face_smile.png';
}

export function getPoseAssetUrl(char: CharacterProfile, pose: MascotPose): string {
  const key = detectMascotKey(char);
  if (key === 'custom') {
    return char.referenceImage || '/assets/mascot/chiku_stand.png';
  }
  if (key === 'chiku' && pose === 'stand' && char.referenceImage?.includes('chiku_2_stand')) {
    return '/assets/mascot/chiku_2_stand.png';
  }
  return `/assets/mascot/${key}_${pose}.png`;
}

const CHIKU_ANCHORS: Record<MascotPose, MouthAnchor> = {
  stand: { xRatio: 0.501, yRatio: 0.426, wRatio: 0.155, hRatio: 0.082, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  wave: { xRatio: 0.598, yRatio: 0.439, wRatio: 0.160, hRatio: 0.082, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  point: { xRatio: 0.415, yRatio: 0.443, wRatio: 0.160, hRatio: 0.082, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  frame: { xRatio: 0.506, yRatio: 0.410, wRatio: 0.175, hRatio: 0.080, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  run: { xRatio: 0.745, yRatio: 0.441, wRatio: 0.150, hRatio: 0.080, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  box: { xRatio: 0.397, yRatio: 0.401, wRatio: 0.145, hRatio: 0.080, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
  jump: { xRatio: 0.478, yRatio: 0.306, wRatio: 0.160, hRatio: 0.082, style: 'robot', skinColor: '#131D38', lipColor: '#FF7300' },
};

const ANAYA_ANCHORS: Record<MascotPose, MouthAnchor> = {
  stand: { xRatio: 0.481, yRatio: 0.237, wRatio: 0.145, hRatio: 0.056, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  wave: { xRatio: 0.617, yRatio: 0.258, wRatio: 0.145, hRatio: 0.056, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  point: { xRatio: 0.477, yRatio: 0.258, wRatio: 0.145, hRatio: 0.056, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  frame: { xRatio: 0.501, yRatio: 0.273, wRatio: 0.155, hRatio: 0.056, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  run: { xRatio: 0.537, yRatio: 0.250, wRatio: 0.130, hRatio: 0.054, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  box: { xRatio: 0.356, yRatio: 0.274, wRatio: 0.130, hRatio: 0.054, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
  jump: { xRatio: 0.478, yRatio: 0.260, wRatio: 0.140, hRatio: 0.056, style: 'human', skinColor: '#FDBD80', lipColor: '#B5473E' },
};

const AJJI_ANCHORS: Record<MascotPose, MouthAnchor> = {
  stand: { xRatio: 0.535, yRatio: 0.225, wRatio: 0.165, hRatio: 0.060, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  wave: { xRatio: 0.635, yRatio: 0.258, wRatio: 0.155, hRatio: 0.060, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  point: { xRatio: 0.418, yRatio: 0.259, wRatio: 0.150, hRatio: 0.060, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  frame: { xRatio: 0.535, yRatio: 0.265, wRatio: 0.175, hRatio: 0.060, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  run: { xRatio: 0.670, yRatio: 0.249, wRatio: 0.135, hRatio: 0.056, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  box: { xRatio: 0.331, yRatio: 0.263, wRatio: 0.135, hRatio: 0.055, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
  jump: { xRatio: 0.560, yRatio: 0.261, wRatio: 0.155, hRatio: 0.060, style: 'human', skinColor: '#F9BA7D', lipColor: '#A93D38' },
};

export function getPoseMouthAnchor(char: CharacterProfile, pose: MascotPose): MouthAnchor {
  const key = detectMascotKey(char);
  if (key === 'chiku') return CHIKU_ANCHORS[pose] || CHIKU_ANCHORS.stand;
  if (key === 'anaya') return ANAYA_ANCHORS[pose] || ANAYA_ANCHORS.stand;
  if (key === 'ajji') return AJJI_ANCHORS[pose] || AJJI_ANCHORS.stand;
  return (
    char.mouthAnchor || {
      xRatio: 0.5,
      yRatio: 0.35,
      wRatio: 0.14,
      hRatio: 0.06,
      style: char.roleType === 'Friendly AI Robot' || char.isMascot ? 'robot' : 'human',
      skinColor: '#FDBD80',
      lipColor: '#B5473E',
    }
  );
}

export function hydrateCharacterWithLatestMascots(char: CharacterProfile): CharacterProfile {
  const normalizedId = normalizeCharacterId(char.id);
  const key = detectMascotKey({ ...char, id: normalizedId });
  if (key === 'chiku') {
    const isV2 = char.referenceImage?.includes('Chiku_2') || char.referenceImage?.includes('chiku_2');
    return {
      ...char,
      id: normalizedId,
      referenceImage: isV2 ? '/assets/mascot/chiku_2_stand.png' : '/assets/mascot/chiku_stand.png',
      mouthAnchor: CHIKU_ANCHORS.stand,
    };
  }
  if (key === 'anaya') {
    return {
      ...char,
      id: normalizedId,
      referenceImage: '/assets/mascot/anaya_stand.png',
      mouthAnchor: ANAYA_ANCHORS.stand,
    };
  }
  if (key === 'ajji') {
    return {
      ...char,
      id: normalizedId,
      referenceImage: '/assets/mascot/ajji_stand.png',
      mouthAnchor: AJJI_ANCHORS.stand,
    };
  }
  return char;
}

function compactPhrase(raw: string, maxLen = 38): string {
  const clean = raw
    .replace(/\s+/g, ' ')
    .replace(/^Let us look at [^:]+:\s*/i, '')
    .trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1).replace(/\s+\S*$/, '') + '…';
}

export function deriveChalkboardSlide(
  scene: SceneItem,
  projectTopic: string,
  options?: { revealAnswer?: boolean }
): ChalkboardSlideData {
  const kw = (scene.subtitleKeyword || 'CONCEPT').toUpperCase();
  const turns = scene.dialogueTurns || [];
  const leadText = turns[0]?.textEn || scene.narrationEn || '';
  const coText = turns[1]?.textEn || '';
  const thirdTurn = turns[2];
  const revealAnswer = options?.revealAnswer ?? true;

  const sentences = leadText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (scene.sectionType === 'Hook') {
    if (kw.includes('REVISION')) {
      return {
        headerTag: `REVISION BRIDGE · LAST -> TODAY`,
        boardTitle: compactPhrase(scene.title || `Recap -> ${projectTopic}`, 40),
        diagramMode: 'steps',
        nodes: [
          {
            badge: 'R',
            heading: 'Last Chapter',
            detail: compactPhrase(leadText, 42),
          },
          {
            badge: '↔',
            heading: 'Link Clue',
            detail: compactPhrase(coText || 'Connecting yesterday with today!', 42),
          },
          {
            badge: '★',
            heading: 'Today Goal',
            detail: compactPhrase(thirdTurn?.textEn || projectTopic, 42),
          },
        ],
        takeawayLine: `REVISE PREVIOUS  ->  LINK  ->  LEARN ${compactPhrase(projectTopic, 18).toUpperCase()}`,
      };
    }

    if (kw.includes('DEFINITION') || kw.includes('TOPIC INTRO')) {
      return {
        headerTag: 'DEFINITION & LESSON ROADMAP',
        boardTitle: compactPhrase(scene.title || projectTopic, 40),
        diagramMode: 'flow',
        nodes: [
          {
            badge: 'DEF',
            heading: 'Definition',
            detail: compactPhrase(sentences[0] || `Clear meaning of ${projectTopic}`, 52),
          },
          {
            badge: 'WHY',
            heading: 'Big Picture',
            detail: compactPhrase(sentences[1] || leadText, 52),
          },
          {
            badge: 'MAP',
            heading: 'What We Learn',
            detail: compactPhrase(coText || 'Definitions, Examples, Key Terms & Fun Facts!', 48),
          },
        ],
        takeawayLine: `DEFINITION  ->  DEEP EXPLANATION  ->  WORKED EXAMPLES`,
      };
    }

    return {
      headerTag: `CURIOSITY SPARK · ${kw}`,
      boardTitle: compactPhrase(scene.title || projectTopic, 40),
      diagramMode: 'quiz',
      nodes: [
        {
          badge: '?',
          heading: 'Teacher Question',
          detail: compactPhrase(sentences[0] || `Why does ${projectTopic} work?`, 44),
        },
        {
          badge: '2',
          heading: 'Student Clue',
          detail: compactPhrase(coText || 'Observe how simple patterns connect!', 44),
        },
        {
          badge: '!',
          heading: 'Chapter Focus',
          detail: compactPhrase(projectTopic, 44),
        },
      ],
      takeawayLine: `ASK  ->  OBSERVE  ->  UNDERSTAND CONCEPT`,
    };
  }

  if (scene.sectionType === 'Real-World Example') {
    if (kw.includes('APPLICATIONS')) {
      return {
        headerTag: 'APPLICATIONS, FUN FACT & TRY IT',
        boardTitle: compactPhrase(scene.title || `Real-Life Uses: ${projectTopic}`, 40),
        diagramMode: 'story',
        nodes: [
          {
            badge: '1',
            heading: 'Real-Life Uses',
            detail: compactPhrase(leadText, 48),
          },
          {
            badge: '2',
            heading: 'Fun Fact & Activity',
            detail: compactPhrase(thirdTurn?.textEn || coText || 'Observe this in everyday life!', 48),
          },
        ],
        takeawayLine: `APPLICATIONS  ·  FUN FACTS  ·  HANDS-ON DISCOVERY`,
      };
    }

    return {
      headerTag: `WORKED EXAMPLES · ${kw.replace(/^EXAMPLE\s*·\s*/i, '') || 'REAL LIFE'}`,
      boardTitle: compactPhrase(scene.title, 40),
      diagramMode: 'story',
      nodes: [
        {
          badge: 'EX1',
          heading: 'Example 1',
          detail: compactPhrase(leadText || 'Everyday home & school example', 50),
        },
        {
          badge: 'EX2',
          heading: 'Example 2',
          detail: compactPhrase(thirdTurn?.textEn || coText || sentences[1] || 'Another real-world observation!', 50),
        },
      ],
      takeawayLine: `MULTIPLE WORKED EXAMPLES  ·  CONCEPT IN REAL LIFE`,
    };
  }

  if (scene.sectionType === 'Interactive Question') {
    const isBlank = kw.includes('BLANK') || leadText.includes('_____');
    const answerTag = thirdTurn?.keyword?.replace(/^ANSWER:\s*/i, '').trim() || '';
    const answerSentence = thirdTurn?.textEn || answerTag || coText;

    return {
      headerTag: isBlank ? 'FILL IN THE BLANK · CHECKPOINT' : 'IN-VIDEO QUIZ · CHECKPOINT',
      boardTitle: compactPhrase(scene.title, 40),
      diagramMode: 'quiz',
      answerRevealed: revealAnswer && Boolean(thirdTurn),
      nodes: [
        {
          badge: isBlank ? '__' : 'Q',
          heading: isBlank ? 'Fill Blank' : 'Quiz Question',
          detail: compactPhrase(leadText, 52),
        },
        revealAnswer && thirdTurn
          ? {
              badge: '✓',
              heading: 'Answer',
              detail: compactPhrase(answerTag ? `${answerTag} — ${answerSentence}` : answerSentence, 52),
            }
          : {
              badge: '…',
              heading: 'Think Pause',
              detail: compactPhrase(coText || 'Pause & think carefully—answer next!', 48),
            },
      ],
      takeawayLine:
        revealAnswer && thirdTurn
          ? `ANSWER REVEALED: ${compactPhrase(answerTag || answerSentence, 30).toUpperCase()}`
          : 'QUESTION -> PAUSE & THINK -> IMMEDIATE ANSWER',
    };
  }

  if (scene.sectionType === 'Conclusion' || scene.sectionType === 'Call to Action') {
    const isHomework =
      kw.includes('HOME ASSIGNMENT') ||
      kw.includes('HOMEWORK') ||
      scene.sectionType === 'Call to Action';
    return {
      headerTag: isHomework ? 'HOME ASSIGNMENT · ADMIN SAVED' : 'COMPLETE CHAPTER SUMMARY',
      boardTitle: isHomework ? 'Home Assignment' : compactPhrase(scene.title, 40),
      diagramMode: 'steps',
      nodes: [
        {
          badge: '1',
          heading: isHomework ? '20–40 Practice Q&A' : 'Core Summary',
          detail: compactPhrase(
            leadText || (isHomework ? 'Brand-new Quiz, Fill Blanks & Q&A' : `You mastered ${projectTopic}!`),
            46
          ),
        },
        {
          badge: '2',
          heading: isHomework ? 'Admin Word & PDF' : 'All Key Concepts',
          detail: compactPhrase(coText || 'All answers stored in Admin Panel!', 46),
        },
      ],
      takeawayLine: isHomework
        ? 'HOME ASSIGNMENT · 20-40 PRACTICE QUESTIONS SAVED IN ADMIN'
        : `CHAPTER SUMMARY  ·  ${compactPhrase(projectTopic, 22).toUpperCase()}`,
    };
  }

  if (kw.includes('KEY TERMS')) {
    return {
      headerTag: 'KEY TERMS & MEMORY TRICK',
      boardTitle: compactPhrase(scene.title || `Key Terms: ${projectTopic}`, 40),
      diagramMode: 'flow',
      nodes: [
        {
          badge: 'ABC',
          heading: 'Key Terms',
          detail: compactPhrase(leadText.replace(/^Before wrapping up,\s*/i, ''), 46),
        },
        {
          badge: 'ASK',
          heading: 'Recall Focus',
          detail: compactPhrase(coText || 'Connect definitions clearly together', 42),
        },
        {
          badge: 'TIP',
          heading: 'Memory Trick',
          detail: compactPhrase(thirdTurn?.textEn || 'Definition -> How It Works -> Examples!', 46),
        },
      ],
      takeawayLine: `KEY DEFINITIONS  ->  VOCABULARY  ->  MEMORY TRICK`,
    };
  }

  // Introduction / Main Concept: Definition + Deep Explanation + How It Works
  const cleanKw = kw.replace(/^DEF\s*·\s*/i, '').trim() || 'CONCEPT';
  const rawParts = leadText
    .split(/[,.;!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 6);

  return {
    headerTag: `DEFINITION & EXPLANATION · ${cleanKw}`,
    boardTitle: compactPhrase(scene.title, 40),
    diagramMode: 'flow',
    nodes: [
      {
        badge: 'DEF',
        heading: 'Definition',
        detail: compactPhrase(sentences[0] || rawParts[0] || scene.title, 46),
      },
      {
        badge: '02',
        heading: 'Explanation',
        detail: compactPhrase(sentences[1] || rawParts[1] || coText || 'Step-by-step concept rule', 46),
      },
      {
        badge: '03',
        heading: 'How It Works',
        detail: compactPhrase(thirdTurn?.textEn || coText || `Clear mastery of ${cleanKw}`, 46),
      },
    ],
    takeawayLine: `${cleanKw}  =  DEFINITION  ->  HOW IT WORKS  ->  EXAMPLES`,
  };
}
