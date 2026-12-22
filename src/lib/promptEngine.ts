import {
  DEFAULT_CHARACTERS,
  GLOBAL_NEGATIVE_PROMPT,
  NATTON_ENVIRONMENTS,
  VIDEO_TEMPLATES,
} from '../data/studioDefaults.ts';
import type {
  AgeGroup,
  AspectRatio,
  CharacterProfile,
  DialogueTurn,
  GroundedResearchPayload,
  HomeworkPack,
  HomeworkQuestionItem,
  ResearchedCheckItem,
  SceneItem,
  SceneSectionType,
  StudyConceptNote,
  StudyVocabularyItem,
  VideoLanguage,
} from '../types/studio.ts';

export interface DocumentSourceSection {
  heading: string;
  content: string;
}

export interface PreviousLessonContext {
  id?: string;
  topic: string;
  subTopics?: string[];
  lessonSummary?: string;
}

interface ConceptModule {
  title: string;
  keyword: string;
  teacherEn: string;
  teacherKn: string;
  studentEn: string;
  studentKn: string;
  exampleEn: string;
  exampleKn: string;
  quizQuestion: string;
  quizOptions: [string, string, string, string];
  quizAnswer: string;
  quizExplanation: string;
  blankPrompt: string;
  blankAnswer: string;
  blankExplanation: string;
  shortQuestion: string;
  shortAnswer: string;
}

interface DomainKnowledge {
  match: RegExp;
  hookQuestion: string;
  hookStudent: string;
  introSummary: string;
  modules: ConceptModule[];
}

const DOMAIN_CURRICULUM_BANK: DomainKnowledge[] = [
  {
    match: /\b(ai|artificial intelligence|machine learning|neural|vision)\b/i,
    hookQuestion: 'How does an AI system learn to recognize your drawing or answer questions like a smart helper?',
    hookStudent: 'Teacher, computers only follow code! So how can AI actually learn from pictures and sounds?',
    introSummary: 'Artificial Intelligence works by studying many examples, finding hidden patterns, testing predictions, and improving with human feedback.',
    modules: [
      {
        title: 'Training Data & Examples',
        keyword: 'DATA',
        teacherEn: 'First, Teacher shows the AI model hundreds of labeled examples—like ripe mangoes vs green leaves—so it notices key visual clues.',
        teacherKn: 'ಮೊದಲಿಗೆ ನಾವು AI ಗೆ ಹಲವು ಉದಾಹರಣೆಗಳನ್ನು ತೋರಿಸುತ್ತೇವೆ, ಆಗ ಅದು ಮುಖ್ಯ ಸುಳಿವುಗಳನ್ನು ಗಮನಿಸುತ್ತದೆ.',
        studentEn: 'Oh, Teacher! That is just like how I practiced reading fruit flashcards before my school quiz!',
        studentKn: 'ಓಹ್ ಟೀಚರ್! ನಾನು ರಸಪ್ರಶ್ನೆಗೆ ಮುನ್ನ ಚಿತ್ರ ಕಾರ್ಡ್‌ಗಳನ್ನು ಅಭ್ಯಾಸ ಮಾಡಿದಂತೆಯೇ ಇದೆ!',
        exampleEn: 'Voice assistants and photo sorters use thousands of clean labeled samples to recognize voices and objects accurately.',
        exampleKn: 'ಧ್ವನಿ ಸಹಾಯಕಗಳು ಮತ್ತು ಫೋಟೋ ಆಪ್‌ಗಳು ಸಾವಿರಾರು ಉದಾಹರಣೆಗಳಿಂದ ವಸ್ತುಗಳನ್ನು ಗುರುತಿಸುತ್ತವೆ.',
        quizQuestion: 'What does an AI model need first in order to start learning accurately?',
        quizOptions: ['Lots of labeled examples', 'Paint brushes', 'Paper airplanes', 'Loud music only'],
        quizAnswer: 'Lots of labeled examples',
        quizExplanation: 'AI discovers useful patterns directly from clean, well-labeled training examples.',
        blankPrompt: 'AI learns by studying labeled _____ and spotting clues inside them.',
        blankAnswer: 'examples',
        blankExplanation: 'Training examples give AI the data it needs to recognize new inputs.',
        shortQuestion: 'Why does clean and varied training data matter when building an AI helper?',
        shortAnswer: 'Clean, varied data helps AI avoid mistakes and recognize patterns fairly in new situations.',
      },
      {
        title: 'Pattern Recognition',
        keyword: 'PATTERNS',
        teacherEn: 'Next, inside layers of math nodes, the model spots repeating patterns—such as curved edges, colors, or word combinations.',
        teacherKn: 'ಮುಂದೆ ಗಣಿತದ ಪದರಗಳಲ್ಲಿ AI ಪುನರಾವರ್ತಿತ ಆಕಾರಗಳು ಮತ್ತು ಮಾದರಿಗಳನ್ನು ಕಂಡುಹಿಡಿಯುತ್ತದೆ.',
        studentEn: 'Teacher, so instead of memorizing one picture forever, it learns the pattern rules that work on brand-new pictures too!',
        studentKn: 'ಟೀಚರ್, ಅಂದರೆ ಒಂದೇ ಚಿತ್ರವನ್ನು ಬಾಯಿಪಾಠ ಮಾಡದೆ ಹೊಸ ಚಿತ್ರಗಳಲ್ಲೂ ಮಾದರಿ ಗುರುತಿಸುತ್ತದೆ!',
        exampleEn: 'When a camera spots a smiling face automatically, it is matching eye and smile patterns learned earlier.',
        exampleKn: 'ಕ್ಯಾಮೆರಾ ನಗುವ ಮುಖವನ್ನು ಗುರುತಿಸುವುದು ಮಾದರಿ ಗುರುತಿಸುವಿಕೆಯ ಉದಾಹರಣೆಯಾಗಿದೆ.',
        quizQuestion: 'How does AI recognize a brand-new puppy photo it has never seen before?',
        quizOptions: ['By matching learned visual patterns', 'By guessing blindly every time', 'By calling a friend', 'By changing screen brightness'],
        quizAnswer: 'By matching learned visual patterns',
        quizExplanation: 'Once patterns like ears, nose, and fur textures are learned, AI applies them to new images.',
        blankPrompt: 'Spotting repeating clues like shapes and edges is called _____ recognition.',
        blankAnswer: 'pattern',
        blankExplanation: 'Pattern recognition lets AI generalize beyond memorized examples.',
        shortQuestion: 'Give one everyday example where AI uses pattern recognition.',
        shortAnswer: 'Face unlock on a tablet or weather forecasting software uses pattern recognition on real-world data.',
      },
      {
        title: 'Feedback & Responsible AI',
        keyword: 'SAFETY',
        teacherEn: 'Finally, when AI makes a wrong guess, feedback corrects its weights—and humans always stay captains to keep AI fair and safe.',
        teacherKn: 'ಕೊನೆಯದಾಗಿ ತಪ್ಪಾದಾಗ ತಿದ್ದುಪಡಿ ಸಿಗುತ್ತದೆ, ಮತ್ತು ತಂತ್ರಜ್ಞಾನ ನ್ಯಾಯವಾಗಿರಲು ಮನುಷ್ಯರೇ ಮಾರ್ಗದರ್ಶಕರು.',
        studentEn: 'Now I see, Teacher! Curious students guide technology with kindness, fairness, and double-checking!',
        studentKn: 'ಈಗ ಅರ್ಥವಾಯಿತು ಟೀಚರ್! ಮನುಷ್ಯರ ಮಾರ್ಗದರ್ಶನದೊಂದಿಗೆ AI ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ!',
        exampleEn: 'Doctors check AI X-ray suggestions carefully so human care and machine speed work as a team.',
        exampleKn: 'ವೈದ್ಯರು ಮತ್ತು AI ಸೇರಿ ರೋಗಿಗಳಿಗೆ ವೇಗವಾಗಿ ಮತ್ತು ಸುರಕ್ಷಿತವಾಗಿ ಚಿಕಿತ್ಸೆ ನೀಡುತ್ತಾರೆ.',
        quizQuestion: 'Who stays responsible for keeping AI fair, safe, and helpful?',
        quizOptions: ['Humans & engineers', 'No one at all', 'Empty batteries', 'Only the keyboard'],
        quizAnswer: 'Humans & engineers',
        quizExplanation: 'People design, audit, and guide every AI tool to ensure safety and fairness.',
        blankPrompt: 'When an AI model makes an error, _____ helps it adjust and improve.',
        blankAnswer: 'feedback',
        blankExplanation: 'Feedback tells the model how far off its prediction was so it can improve.',
        shortQuestion: 'What is the role of humans in responsible AI?',
        shortAnswer: 'Humans verify results, prevent bias, protect privacy, and make final ethical decisions.',
      },
    ],
  },
  {
    match: /\b(code|coding|program|python|loop|algorithm|scratch)\b/i,
    hookQuestion: 'What happens if you give a robot cooking steps in a jumbled, out-of-order list?',
    hookStudent: 'Haha Teacher, it might pour milk before putting the cup down! Order matters a lot in coding!',
    introSummary: 'Coding turns human logic into clear ordered sequences, smart loops, and branching decisions that computers execute reliably.',
    modules: [
      {
        title: 'Algorithms & Sequences',
        keyword: 'SEQUENCE',
        teacherEn: 'An algorithm is a step-by-step recipe. Notice on our chalkboard: Step 1 must finish cleanly before Step 2 begins.',
        teacherKn: 'ಅಲ್ಗಾರಿದಮ್ ಅಂದರೆ ಹಂತ-ಹಂತದ ಸ್ಪಷ್ಟ ಪಾಕವಿಧಾನದಂತೆ ಕ್ರಮಬದ್ಧ ಸೂಚನೆಗಳ ಪಟ್ಟಿ.',
        studentEn: 'Got it, Teacher! If I swap two lines in a sequence, the sprite walks the wrong way right away!',
        studentKn: 'ಅರ್ಥವಾಯಿತು ಟೀಚರ್! ಕ್ರಮ ಬದಲಿಸಿದರೆ ಪಾತ್ರ ತಪ್ಪು ದಾರಿಯಲ್ಲಿ ನಡೆಯುತ್ತದೆ!',
        exampleEn: 'Traffic lights follow a strict timed sequence: Green, then Yellow, then Red—never out of order.',
        exampleKn: 'ಟ್ರಾಫಿಕ್ ಸಿಗ್ನಲ್ ದೀಪಗಳು ಹಸಿರು, ಹಳದಿ ಮತ್ತು ಕೆಂಪು ಕ್ರಮವನ್ನು ಪಾಲಿಸುತ್ತವೆ.',
        quizQuestion: 'What do we call a clear, ordered step-by-step set of instructions for a computer?',
        quizOptions: ['Algorithm', 'Wallpaper', 'Battery pack', 'Speaker cone'],
        quizAnswer: 'Algorithm',
        quizExplanation: 'An algorithm defines exact ordered steps to solve a problem or complete a task.',
        blankPrompt: 'Following Step 1, then Step 2, then Step 3 in strict order is called a _____.',
        blankAnswer: 'sequence',
        blankExplanation: 'Sequences execute instructions in exact top-to-bottom order.',
        shortQuestion: 'Why does instruction order matter in a sequence?',
        shortAnswer: 'Computers follow commands literally in order, so swapped steps produce wrong results.',
      },
      {
        title: 'Loops & Conditionals',
        keyword: 'LOOPS',
        teacherEn: 'When a robot needs to water 10 plants, a loop repeats the rule cleanly—and an IF condition decides when to stop or branch!',
        teacherKn: 'ಒಂದೇ ಕೆಲಸವನ್ನು ಹತ್ತು ಬಾರಿ ಪುನರಾವರ್ತಿಸಲು ಲೂಪ್ ಮತ್ತು ನಿರ್ಧಾರ ತೆಗೆದುಕೊಳ್ಳಲು IF ಷರತ್ತು ಬಳಸುತ್ತೇವೆ.',
        studentEn: 'Teacher, that saves dozens of lines of code AND lets my game check if the player scored a star!',
        studentKn: 'ಟೀಚರ್, ಇದರಿಂದ ಕೋಡ್ ಚಿಕ್ಕದಾಗುತ್ತದೆ ಮತ್ತು ಆಟದಲ್ಲಿ ಅಂಕಗಳನ್ನು ಎಣಿಸಬಹುದು!',
        exampleEn: 'A washing machine repeats spin cycles in a loop and uses an IF sensor to stop when clothes are rinsed.',
        exampleKn: 'ವಾಷಿಂಗ್ ಮೆಷಿನ್ ಲೂಪ್ ಬಳಸಿ ತಿರುಗುತ್ತದೆ ಮತ್ತು ಸಮಯ ಮುಗಿದಾಗ ನಿಲ್ಲುತ್ತದೆ.',
        quizQuestion: 'Which coding block repeats an action automatically without rewriting it many times?',
        quizOptions: ['Loop', 'Sticker', 'Margin', 'Font size'],
        quizAnswer: 'Loop',
        quizExplanation: 'A loop repeats code blocks efficiently for a set count or condition.',
        blankPrompt: 'An _____ statement lets a program make a choice based on whether a test is true.',
        blankAnswer: 'IF',
        blankExplanation: 'IF conditionals allow programs to branch and react dynamically.',
        shortQuestion: 'How do loops and conditionals work together in a game?',
        shortAnswer: 'A loop keeps the game frame running while IF conditionals check collisions, keys, and scores.',
      },
    ],
  },
  {
    match: /\b(solar system|planet|sun|earth|mars|jupiter|moon|space|orbit|galaxy)\b/i,
    hookQuestion: 'Why do all eight planets keep circling around the Sun instead of floating away into deep space?',
    hookStudent: 'Teacher! Does an invisible cosmic string hold Earth in its circular path around the Sun?',
    introSummary: 'The Solar System is our Sun and all planets, moons, and rocky bodies held in balanced orbits by gravity.',
    modules: [
      {
        title: 'The Sun & Gravity',
        keyword: 'GRAVITY',
        teacherEn: 'At the center sits the Sun—a glowing star holding 99.8% of our system mass—creating strong gravity that guides every orbit.',
        teacherKn: 'ಸೌರಮಂಡಲದ ಕೇಂದ್ರದಲ್ಲಿರುವ ಸೂರ್ಯನ ಗುರುತ್ವಾಕರ್ಷಣ ಶಕ್ತಿಯು ಎಲ್ಲಾ ಗ್ರಹಗಳನ್ನು ಕಕ್ಷೆಯಲ್ಲಿ ಹಿಡಿದಿಡುತ್ತದೆ.',
        studentEn: 'Aha, Teacher! So gravity acts like that invisible pull keeping Earth moving steadily around the Sun!',
        studentKn: 'ಆಹಾ ಟೀಚರ್! ಸೂರ್ಯನ ಗುರುತ್ವಾಕರ್ಷಣೆಯೇ ಭೂಮಿಯನ್ನು ಅದೇ ದಾರಿಯಲ್ಲಿ ತಿರುಗಿಸುತ್ತದೆ!',
        exampleEn: 'Just like spinning a ball tied to a ribbon around your hand, forward motion plus inward pull creates a stable orbit.',
        exampleKn: 'ದಾರಕ್ಕೆ ಕಟ್ಟಿದ ಚೆಂಡನ್ನು ತಿರುಗಿಸಿದಂತೆ, ಆಕರ್ಷಣೆಯು ಗ್ರಹಗಳನ್ನು ಕಕ್ಷೆಯಲ್ಲಿ ಇಡುತ್ತದೆ.',
        quizQuestion: 'Which force keeps all planets moving in curved orbits around the Sun?',
        quizOptions: ['Gravity', 'Magnetism from shoes', 'Wind', 'Ocean waves'],
        quizAnswer: 'Gravity',
        quizExplanation: 'The Sun’s massive gravity pulls planets inward while their sideways speed keeps them orbiting.',
        blankPrompt: 'The Sun is a glowing _____ at the center of our Solar System.',
        blankAnswer: 'star',
        blankExplanation: 'Our Sun is a medium-sized star that provides heat, light, and gravitational pull.',
        shortQuestion: 'What would happen to Earth if the Sun’s gravity suddenly disappeared?',
        shortAnswer: 'Without the Sun’s gravity pulling inward, Earth would travel straight off into space instead of orbiting.',
      },
      {
        title: 'Inner Rocky vs Outer Gas Giants',
        keyword: 'PLANETS',
        teacherEn: 'The four inner planets—Mercury, Venus, Earth, Mars—are rocky; beyond the asteroid belt spin giant Jupiter, Saturn, Uranus, and Neptune.',
        teacherKn: 'ಬುಧ, ಶುಕ್ರ, ಭೂಮಿ, ಮಂಗಳ ಕಲ್ಲಿನ ಗ್ರಹಗಳಾದರೆ ಗುರು, ಶನಿ, ಯುರೇನಸ್, ನೆಪ್ಚೂನ್ ಅನಿಲ ಮತ್ತು ಹಿಮದ ದೈತ್ಯ ಗ್ರಹಗಳು.',
        studentEn: 'Teacher! Earth sits right in the Goldilocks zone—not too boiling like Mercury and not freezing like Neptune!',
        studentKn: 'ಟೀಚರ್! ಭೂಮಿ ಸರಿಯಾದ ದೂರದಲ್ಲಿ ಇರುವುದರಿಂದ ಇಲ್ಲಿ ನೀರು ಮತ್ತು ಜೀವಸಂಕುಲ ಸಾಧ್ಯವಾಗಿದೆ!',
        exampleEn: 'Jupiter is so wide that over 1,300 Earths could fit inside, and Saturn shines with icy ring highways.',
        exampleKn: 'ಗುರು ಗ್ರಹ ಅತ್ಯಂತ ದೊಡ್ಡದಾಗಿದೆ ಮತ್ತು ಶನಿ ಗ್ರಹವು ಮಂಜುಗಡ್ಡೆಯ ಸುಂದರ ಉಂಗುರಗಳನ್ನು ಹೊಂದಿದೆ.',
        quizQuestion: 'Which four planets are closest to the Sun and made mainly of rock?',
        quizOptions: ['Mercury, Venus, Earth, Mars', 'Jupiter, Saturn, Uranus, Neptune', 'Pluto and Ceres only', 'Moon and Titan'],
        quizAnswer: 'Mercury, Venus, Earth, Mars',
        quizExplanation: 'The inner four planets have solid rocky crusts and sit inside the asteroid belt.',
        blankPrompt: 'Saturn is famous across the Solar System for its bright icy _____.',
        blankAnswer: 'rings',
        blankExplanation: 'Saturn’s iconic rings are made of billions of ice and rock particles orbiting the planet.',
        shortQuestion: 'Why can Earth support liquid water and living things while Mercury cannot?',
        shortAnswer: 'Earth orbits at the ideal distance with a protective atmosphere, keeping temperatures just right for liquid water.',
      },
    ],
  },
  {
    match: /\b(plant|photosynthesis|leaf|leaves|chlorophyll|seed|botany|water cycle|rain|evaporation|condensation)\b/i,
    hookQuestion: 'How does nature recycle water and make fresh food using nothing but sunlight, air, water, and green leaves?',
    hookStudent: 'Teacher! Plants have no kitchens or stoves—how do green leaves cook sugar right in the sunlight?',
    introSummary: 'Nature works through sun-powered cycles: leaves capture sunlight via chlorophyll for photosynthesis while solar heat drives the water cycle.',
    modules: [
      {
        title: 'Sunlight, Chlorophyll & Inputs',
        keyword: 'CHLOROPHYLL',
        teacherEn: 'Notice on the green board: roots drink water, tiny leaf pores breathe carbon dioxide, and green chlorophyll traps bright sunlight.',
        teacherKn: 'ಬೇರುಗಳು ನೀರು ಹೀರುತ್ತವೆ, ಎಲೆಗಳು ಕಾರ್ಬನ್ ಡೈಆಕ್ಸೈಡ್ ಮತ್ತು ಸೂರ್ಯನ ಬೆಳಕನ್ನು ಕ್ಲೋರೋಫಿಲ್ ಮೂಲಕ ಪಡೆಯುತ್ತವೆ.',
        studentEn: 'Wow, Teacher! So sunlight is the energy spark, water and CO2 are ingredients, and green chlorophyll is the solar panel!',
        studentKn: 'ವಾಹ್ ಟೀಚರ್! ಕ್ಲೋರೋಫಿಲ್ ಸೌರ ಫಲಕದಂತೆ ಸೂರ್ಯನ ಶಕ್ತಿಯನ್ನು ಹಿಡಿದಿಡುತ್ತದೆ!',
        exampleEn: 'Every morning dew-covered leaf in a garden becomes a silent green solar factory.',
        exampleKn: 'ತೋಟದ ಪ್ರತಿಯೊಂದು ಹಸಿರು ಎಲೆಯೂ ಸೂರ್ಯನ ಬೆಳಕಿನಲ್ಲಿ ಆಹಾರ ತಯಾರಿಸುತ್ತದೆ.',
        quizQuestion: 'Which green pigment inside leaves captures sunlight energy?',
        quizOptions: ['Chlorophyll', 'Chalk dust', 'Iron filings', 'Sand'],
        quizAnswer: 'Chlorophyll',
        quizExplanation: 'Chlorophyll absorbs sunlight and gives plant leaves their green color.',
        blankPrompt: 'During photosynthesis, plants release vital _____ gas that humans and animals breathe.',
        blankAnswer: 'oxygen',
        blankExplanation: 'Leaves produce glucose food for growth and release oxygen into the air.',
        shortQuestion: 'Name the three main inputs a green plant needs for photosynthesis.',
        shortAnswer: 'A plant needs sunlight, water from the soil, and carbon dioxide from the air.',
      },
      {
        title: 'Water Cycle & Continuous Balance',
        keyword: 'CYCLE',
        teacherEn: 'Similarly, sun warmth evaporates ocean water into invisible vapor, which cools into clouds by condensation and returns as rain.',
        teacherKn: 'ಅದೇ ರೀತಿ ಸೂರ್ಯನ ಶಾಖದಿಂದ ನೀರು ಆವಿಯಾಗಿ ಮೋಡಗಳಾಗಿ ಮತ್ತೆ ಮಳೆಯಾಗಿ ಭೂಮಿಗೆ ಬರುತ್ತದೆ.',
        studentEn: 'Teacher, evaporation rises up, condensation forms fluffy clouds, and precipitation waters every plant again!',
        studentKn: 'ಟೀಚರ್, ಆವಿಯಾಗುವಿಕೆ, ಸಾಂದ್ರೀಕರಣ ಮತ್ತು ಮಳೆ ಸೇರಿ ಭೂಮಿಗೆ ನಿರಂತರ ನೀರು ನೀಡುತ್ತವೆ!',
        exampleEn: 'Cold water droplets forming on the outside of a chilled steel glass show condensation right in Ajji’s kitchen!',
        exampleKn: 'ತಣ್ಣನೆಯ ಲೋಟದ ಹೊರಗೆ ನೀರಿನ ಹನಿಗಳು ಕಾಣಿಸಿಕೊಳ್ಳುವುದು ಸಾಂದ್ರೀಕರಣದ ಸುಲಭ ಉದಾಹರಣೆ.',
        quizQuestion: 'What process turns rising water vapor back into tiny cloud droplets when cooled?',
        quizOptions: ['Condensation', 'Erosion', 'Friction', 'Magnetism'],
        quizAnswer: 'Condensation',
        quizExplanation: 'Cooling water vapor condenses around tiny dust specks to build clouds.',
        blankPrompt: 'Heating liquid water into vapor using sunlight energy is called _____.',
        blankAnswer: 'evaporation',
        blankExplanation: 'Evaporation lifts freshwater vapor from oceans, lakes, and rivers into the sky.',
        shortQuestion: 'How do photosynthesis and the water cycle support life together on Earth?',
        shortAnswer: 'The water cycle delivers fresh rainfall to roots while plants use water and sunlight to produce food and oxygen.',
      },
    ],
  },
  {
    match: /\b(fraction|math|geometry|angle|decimal|multiply|division|number|algebra)\b/i,
    hookQuestion: 'Suppose you and three friends share one delicious pizza equally—what number describes a single slice?',
    hookStudent: 'Ooh Teacher! It is less than one whole pizza, so we cannot just say 1 or 2—how do we write part of a whole?',
    introSummary: 'Fractions and mathematics let us measure equal parts of a whole accurately using numerators, denominators, and clear patterns.',
    modules: [
      {
        title: 'Numerator & Denominator',
        keyword: 'PARTS',
        teacherEn: 'A fraction has two clear numbers: the bottom denominator tells total equal slices; the top numerator counts how many slices we take.',
        teacherKn: 'ಭಿನ್ನರಾಶಿಯಲ್ಲಿ ಕೆಳಗಿನ ಛೇದವು ಒಟ್ಟು ಸಮ ಭಾಗಗಳನ್ನು ಮತ್ತು ಮೇಲಿನ ಅಂಶವು ನಾವು ತೆಗೆದುಕೊಂಡ ಭಾಗಗಳನ್ನು ತೋರಿಸುತ್ತದೆ.',
        studentEn: 'That makes sense, Teacher! In 3/4, 4 means the whole cake was cut into four equal quarters, and 3 are on our plate!',
        studentKn: 'ಅರ್ಥವಾಯಿತು ಟೀಚರ್! 3/4 ಅಂದರೆ 4 ಸಮ ಭಾಗಗಳಲ್ಲಿ 3 ಭಾಗಗಳನ್ನು ತೆಗೆದುಕೊಂಡಿದ್ದೇವೆ!',
        exampleEn: 'Half an hour (1/2) on a round clock splits 60 minutes evenly into 30 equal minutes.',
        exampleKn: 'ಗಡಿಯಾರದಲ್ಲಿ ಅರ್ಧ ಗಂಟೆ ಅಂದರೆ 60 ನಿಮಿಷಗಳ 1/2 ಭಾಗವಾದ 30 ನಿಮಿಷಗಳು.',
        quizQuestion: 'In the fraction 5/8, what does the denominator 8 tell you?',
        quizOptions: ['Total equal parts in one whole', 'Five extra pizzas', 'Eight minus five', 'Color of the plate'],
        quizAnswer: 'Total equal parts in one whole',
        quizExplanation: 'The bottom number (denominator) always defines the total equal divisions of the whole.',
        blankPrompt: 'The top number in a fraction is called the _____.',
        blankAnswer: 'numerator',
        blankExplanation: 'The numerator counts how many equal parts are shaded or selected.',
        shortQuestion: 'Why must all pieces be equal before writing a fraction?',
        shortAnswer: 'A fraction measures fair, identical portions of a whole; unequal slices would misrepresent the amount.',
      },
      {
        title: 'Equivalent Fractions & Real Sharing',
        keyword: 'EQUIVALENT',
        teacherEn: 'Watch the chalkboard! Half a chocolate bar equals two quarters (1/2 = 2/4) because both cover the exact same total amount.',
        teacherKn: 'ಬೋರ್ಡ್ ನೋಡಿ! 1/2 ಮತ್ತು 2/4 ಒಂದೇ ಪ್ರಮಾಣವನ್ನು ತೋರಿಸುವ ಸಮಾನ ಭಿನ್ನರಾಶಿಗಳಾಗಿವೆ.',
        studentEn: 'Whoa Teacher! Even though the cuts got smaller, multiplying top and bottom by the same number keeps the value equal!',
        studentKn: 'ವಾಹ್ ಟೀಚರ್! ಅಂಶ ಮತ್ತು ಛೇದವನ್ನು ಒಂದೇ ಸಂಖ್ಯೆಯಿಂದ ಗುಣಿಸಿದಾಗ ಮೌಲ್ಯ ಸಮಾನವಾಗಿರುತ್ತದೆ!',
        exampleEn: 'Splitting a 1/2 cup measuring scoop into two 1/4 scoops gives the exact same milk amount for kheer!',
        exampleKn: 'ಒಂದು 1/2 ಕಪ್ ಅಥವಾ ಎರಡು 1/4 ಕಪ್ ಹಾಲು ಅಳತೆಯಲ್ಲಿ ಒಂದೇ ಪ್ರಮಾಣವಾಗಿರುತ್ತದೆ.',
        quizQuestion: 'Which fraction is equivalent in value to 1/2?',
        quizOptions: ['3/6', '2/5', '1/3', '4/9'],
        quizAnswer: '3/6',
        quizExplanation: 'Multiplying numerator and denominator of 1/2 by 3 gives 3/6, representing the exact same half.',
        blankPrompt: 'Fractions that look different yet represent the same total amount are called _____ fractions.',
        blankAnswer: 'equivalent',
        blankExplanation: 'Equivalent fractions share the exact same proportion on a number line or bar model.',
        shortQuestion: 'How do you quickly create an equivalent fraction from 2/3?',
        shortAnswer: 'Multiply both 2 and 3 by the same nonzero whole number, such as 2, to get 4/6.',
      },
    ],
  },
];

function adaptSentenceForAge(text: string, ageGroup: AgeGroup): string {
  if (ageGroup === '4-6') {
    return text
      .replace(/Artificial Intelligence/g, 'Smart AI')
      .replace(/photosynthesis/gi, 'leaf food-making')
      .replace(/condensation/gi, 'cloud-cooling')
      .replace(/evaporation/gi, 'sun-warming')
      .replace(/denominator/gi, 'bottom slice number')
      .replace(/numerator/gi, 'top count number');
  }
  return text;
}

export function parseSubTopicsInput(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 2)
    .slice(0, 12);
}

function cleanKeywordToken(raw: string, fallback = 'CONCEPT'): string {
  const token = raw
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .find((w) => w.length >= 3);
  return (token || fallback).toUpperCase().slice(0, 14);
}

function pickDomainMatch(mainTopic: string, subTopics: string[] = []): DomainKnowledge | null {
  const combined = `${mainTopic} ${subTopics.join(' ')}`;
  return DOMAIN_CURRICULUM_BANK.find((item) => item.match.test(combined)) || null;
}

function buildModuleForSubTopic(
  mainTopic: string,
  subTopic: string,
  subIndex: number,
  domain: DomainKnowledge | null,
  ageGroup: AgeGroup
): ConceptModule {
  const cleanSub = subTopic.trim();
  const cleanMain = mainTopic.trim() || 'This Chapter';

  if (domain) {
    const matchedMod =
      domain.modules.find((m) => {
        const words = m.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
        return words.some((w) => cleanSub.toLowerCase().includes(w));
      }) || domain.modules[subIndex % domain.modules.length];

    // If the subtopic matches an existing rich module title closely, keep rich text; otherwise tailor it around subTopic!
    const subLower = cleanSub.toLowerCase();
    const isExactMatch =
      matchedMod.title.toLowerCase().includes(subLower) ||
      subLower.includes(matchedMod.keyword.toLowerCase());

    if (isExactMatch) {
      return matchedMod;
    }

    const kw = cleanKeywordToken(cleanSub, matchedMod.keyword);
    return {
      title: cleanSub,
      keyword: kw,
      teacherEn: adaptSentenceForAge(
        `Now let us focus on ${cleanSub} inside ${cleanMain}. ${matchedMod.teacherEn}`,
        ageGroup
      ),
      teacherKn: `${cleanMain} ಪಾಠದಲ್ಲಿ ಈಗ "${cleanSub}" ಬಗ್ಗೆ ನೋಡೋಣ. ${matchedMod.teacherKn}`,
      studentEn: adaptSentenceForAge(
        `Teacher, how does ${cleanSub} connect with what you just showed on the chalkboard?`,
        ageGroup
      ),
      studentKn: `ಟೀಚರ್, "${cleanSub}" ನಮ್ಮ ಪಾಠದ ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೇಗೆ ಸಂಬಂಧಿಸಿದೆ?`,
      exampleEn: `Focusing on ${cleanSub}: ${matchedMod.exampleEn}`,
      exampleKn: `${cleanSub} ಉದಾಹರಣೆ: ${matchedMod.exampleKn}`,
      quizQuestion: `In our lesson on ${cleanMain}, why is ${cleanSub} such an essential part?`,
      quizOptions: [
        `It explains a key building block of ${cleanSub}`,
        'It has nothing to do with the chapter',
        'It replaces reading and observation',
        'It only works when power is off',
      ],
      quizAnswer: `It explains a key building block of ${cleanSub}`,
      quizExplanation: `${cleanSub} directly connects concepts in ${cleanMain} so everything fits together logically.`,
      blankPrompt: `Understanding _____ helps us master how ${cleanMain} works step by step.`,
      blankAnswer: cleanSub,
      blankExplanation: `${cleanSub} is one of the core sub-topics of ${cleanMain}.`,
      shortQuestion: `Explain the role of "${cleanSub}" in your own words from "${cleanMain}".`,
      shortAnswer: `${cleanSub} works with the rest of ${cleanMain} by connecting core rules to real-world examples.`,
    };
  }

  // Universal subject-intelligent synthesizer for ANY user-entered chapter topic + sub-topic!
  const kw = cleanKeywordToken(cleanSub, `PART${subIndex + 1}`);
  return {
    title: cleanSub,
    keyword: kw,
    teacherEn: adaptSentenceForAge(
      `Look closely at the green board! Under ${cleanMain}, the sub-topic "${cleanSub}" shows the cause-and-effect rule that drives how this part works step by step.`,
      ageGroup
    ),
    teacherKn: `${cleanMain} ಅಧ್ಯಾಯದಲ್ಲಿ "${cleanSub}" ಎಂಬ ಉಪವಿಷಯವು ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ ಎಂಬ ಮುಖ್ಯ ನಿಯಮವನ್ನು ತೋರಿಸುತ್ತದೆ.`,
    studentEn: adaptSentenceForAge(
      `Teacher, that visual breakdown makes ${cleanSub} click! Where do we spot ${cleanSub} outside our classroom?`,
      ageGroup
    ),
    studentKn: `ಟೀಚರ್, ಈ ಚಿತ್ರದ ವಿವರಣೆಯಿಂದ ${cleanSub} ಸುಲಭವಾಗಿ ಅರ್ಥವಾಯಿತು! ನಿಜ ಜೀವನದಲ್ಲಿ ಇದನ್ನು ಎಲ್ಲಿ ನೋಡಬಹುದು?`,
    exampleEn: adaptSentenceForAge(
      `Think about everyday life around home and school: whenever we observe ${cleanSub}, we can trace how ${cleanMain} turns a small trigger into a clear visible result.`,
      ageGroup
    ),
    exampleKn: `ಮನೆ ಮತ್ತು ಶಾಲೆಯ ಸುತ್ತಮುತ್ತ ${cleanSub} ಹೇಗೆ ${cleanMain} ಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ ಎಂಬುದನ್ನು ನೋಡಬಹುದು.`,
    quizQuestion: `When studying "${cleanSub}" inside "${cleanMain}", what should we notice first?`,
    quizOptions: [
      `How ${cleanSub} causes a clear step-by-step result`,
      'Guessing randomly without checking clues',
      'Skipping how the steps connect',
      'Memorizing without understanding why',
    ],
    quizAnswer: `How ${cleanSub} causes a clear step-by-step result`,
    quizExplanation: `Observing cause, effect, and visual clues builds real conceptual mastery of ${cleanSub}.`,
    blankPrompt: `In our chapter "${cleanMain}", studying _____ shows us how the core idea works in real life.`,
    blankAnswer: cleanSub,
    blankExplanation: `${cleanSub} bridges classroom theory inside ${cleanMain} to real-world examples.`,
    shortQuestion: `Write 2 key points you learned about "${cleanSub}" in "${cleanMain}".`,
    shortAnswer: `${cleanSub} is a key part of ${cleanMain} that shows step-by-step cause and effect through practical examples.`,
  };
}

export function getSceneCountForDuration(durationSec: number): number {
  if (durationSec <= 20) return 5;
  if (durationSec <= 40) return 6;
  if (durationSec <= 55) return 7;
  if (durationSec <= 75) return 8;
  if (durationSec <= 105) return 10;
  if (durationSec <= 150) return 12;
  if (durationSec <= 240) return 16;
  return Math.min(30, Math.max(18, Math.round(durationSec / 12)));
}

function summarizeDocSentence(raw: string, maxChars = 185): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  let out = '';
  for (const s of sentences) {
    if ((out + ' ' + s).trim().length <= maxChars) {
      out = (out + ' ' + s).trim();
    } else {
      break;
    }
  }
  if (!out) {
    out = cleaned.slice(0, maxChars).replace(/\s+\S*$/, '') + '.';
  }
  return out;
}

function normalizeQuestionFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildInteractiveCheckBlueprint(params: {
  titlePrefix: string;
  subTopic: string;
  check: ResearchedCheckItem;
  studentShort: string;
  camera?: string;
}): RawSceneBlueprint {
  const isBlank = params.check.type === 'fill_blank' || params.check.question.includes('_____');
  const opts = params.check.options?.slice(0, 4) || [];
  const optText =
    !isBlank && opts.length >= 2
      ? ` ${opts.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join(', ')}?`
      : '';

  return {
    sectionType: 'Interactive Question',
    title: `${params.titlePrefix}: ${params.subTopic}`,
    keyword: isBlank ? 'FILL BLANK' : 'QUIZ · QUESTION',
    emotion: 'Playful Questioning',
    camera: params.camera || 'Direct classroom eye-level shot',
    action: `Teacher presenting ${isBlank ? 'Fill-in-the-Blank' : 'Quiz'} on Smartboard, Student thinking, then immediate Answer Reveal`,
    turns: [
      {
        speaker: 'primary',
        textEn: isBlank
          ? `Quick Fill in the Blank! ${params.check.question} Think carefully, ${params.studentShort}!`
          : `Quick Quiz Check! ${params.check.question}${optText}`,
        textKn: isBlank
          ? `ಖಾಲಿ ಜಾಗ ತುಂಬಿರಿ! ${params.check.question} ಸರಿಯಾಗಿ ಯೋಚಿಸಿ ${params.studentShort}!`
          : `ರಸಪ್ರಶ್ನೆ ಸಮಯ! ${params.check.question}`,
        keyword: isBlank ? 'FILL BLANK' : 'QUIZ · QUESTION',
      },
      {
        speaker: 'secondary',
        textEn: `Hmm Teacher, let me pause and recall what we just learned about ${params.subTopic}... I think I have it!`,
        textKn: `ಹ್ಮ್ ಟೀಚರ್, ${params.subTopic} ಬಗ್ಗೆ ನಾವು ಕಲಿತಿದ್ದನ್ನು ನೆನಪಿಸಿಕೊಳ್ಳುತ್ತೇನೆ... ನನಗೆ ಉತ್ತರ ಗೊತ್ತಿದೆ!`,
        keyword: 'THINK TIME',
      },
      {
        speaker: 'primary',
        textEn: `Correct! The answer is "${params.check.answer}". ${params.check.explanation}`,
        textKn: `ಸರಿಯಾದ ಉತ್ತರ: "${params.check.answer}"! ${params.check.explanation}`,
        keyword: `ANSWER: ${params.check.answer.slice(0, 30)}`,
      },
    ],
  };
}

interface RawSceneBlueprint {
  sectionType: SceneSectionType;
  title: string;
  keyword: string;
  emotion: string;
  camera: string;
  action: string;
  turns: DialogueTurn[];
}

export function generateScenePlan(params: {
  topic: string;
  subTopics?: string[];
  previousLesson?: PreviousLessonContext;
  ageGroup: AgeGroup;
  language: VideoLanguage;
  durationSec: number;
  aspectRatio: AspectRatio;
  character?: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  twoWayDialogueEnabled?: boolean;
  templateId?: string;
  sourceTitle?: string;
  sourceSections?: DocumentSourceSection[];
  researchedData?: GroundedResearchPayload;
  homeworkQuestionCount?: number;
}): SceneItem[] {
  const teacher =
    params.character ||
    DEFAULT_CHARACTERS.find((c) => c.isMascot) ||
    DEFAULT_CHARACTERS[0];
  const student =
    params.secondaryCharacter ||
    DEFAULT_CHARACTERS.find((c) => c.id === 'char-anaya-girl') ||
    DEFAULT_CHARACTERS.find((c) => c.id !== teacher.id) ||
    DEFAULT_CHARACTERS[1];
  const twoWay = params.twoWayDialogueEnabled !== false;
  const teacherShort = teacher.name.split('(')[0].trim();
  const studentShort = student.name.split('(')[0].trim();

  const researched = params.researchedData;
  const mainTopic = (params.topic || params.sourceTitle || researched?.mainTopic || 'Smart Chapter').trim();
  const explicitSubs = (params.subTopics || []).map((s) => s.trim()).filter(Boolean);
  const docSections = (params.sourceSections || []).filter(
    (s) => s.heading?.trim() && s.content?.trim()
  );

  const effectiveSubs =
    explicitSubs.length > 0
      ? explicitSubs
      : researched?.subTopics?.length
        ? researched.subTopics
        : docSections.length > 0
          ? docSections.map((s) => s.heading.trim())
          : pickDomainMatch(mainTopic)?.modules.map((m) => m.title) || [
              `Core Idea of ${mainTopic}`,
              `How ${mainTopic} Works`,
            ];

  const domain = pickDomainMatch(mainTopic, effectiveSubs);
  const modules = effectiveSubs.map((sub, idx) =>
    buildModuleForSubTopic(mainTopic, sub, idx, domain, params.ageGroup)
  );
  const template = VIDEO_TEMPLATES.find((t) => t.id === params.templateId);
  const hwTargetCount = Math.min(40, Math.max(20, params.homeworkQuestionCount || researched?.homeAssignmentItems?.length || 26));

  const blueprints: RawSceneBlueprint[] = [];

  // 1. Optional Revision Bridge when continuing from a previous chapter
  if (params.previousLesson?.topic) {
    const prevTopic = params.previousLesson.topic.trim();
    const prevSubs =
      params.previousLesson.subTopics && params.previousLesson.subTopics.length > 0
        ? params.previousLesson.subTopics.slice(0, 3).join(', ')
        : 'core concepts and real-world clues';
    blueprints.push({
      sectionType: 'Hook',
      title: `Quick Revision: ${prevTopic} -> ${mainTopic}`,
      keyword: 'REVISION',
      emotion: 'Warm & Encouraging',
      camera: 'Gentle classroom push-in shot',
      action: 'Teacher revising the previous chapter and linking it to today’s new chapter',
      turns: [
        {
          speaker: 'primary',
          textEn: adaptSentenceForAge(
            `Welcome back ${studentShort}! Before we explain "${mainTopic}", let us quickly revise our last chapter "${prevTopic}" and check ${prevSubs} from yesterday’s homework!`,
            params.ageGroup
          ),
          textKn: `ಮತ್ತೆ ಸ್ವಾಗತ ${studentShort}! "${mainTopic}" ಕಲಿಯುವ ಮುನ್ನ ನಮ್ಮ ಹಿಂದಿನ ಪಾಠ "${prevTopic}" ಮತ್ತು ನೆನ್ನೆಯ ಹೋಂವರ್ಕ್ ಅನ್ನು ಪುನರಾವರ್ತಿಸೋಣ!`,
          keyword: 'REVISION',
        },
        {
          speaker: 'secondary',
          textEn: adaptSentenceForAge(
            `Yes ${teacherShort} Teacher! I completed yesterday’s "${prevTopic}" homework! How does it connect to "${mainTopic}" today?`,
            params.ageGroup
          ),
          textKn: `ಹೌದು ${teacherShort} ಟೀಚರ್! ನೆನ್ನೆಯ "${prevTopic}" ಪಾಠದ ಹೋಂವರ್ಕ್ ಪೂರ್ಣಗೊಳಿಸಿದ್ದೇನೆ. ಅದು ಇಂದಿನ "${mainTopic}" ಪಾಠಕ್ಕೆ ಹೇಗೆ ಸಂಬಂಧಿಸಿದೆ?`,
          keyword: 'LINK TOPIC',
        },
        {
          speaker: 'primary',
          textEn: adaptSentenceForAge(
            `Great question! "${prevTopic}" built our foundation—now let us explain "${mainTopic}" and its sub-topics: ${effectiveSubs.slice(0, 3).join(', ')}.`,
            params.ageGroup
          ),
          textKn: `ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ! "${prevTopic}" ನಮಗೆ ಅಡಿಪಾಯ ನೀಡಿತು—ಈಗ "${mainTopic}" ಮತ್ತು ಅದರ ಉಪವಿಷಯಗಳನ್ನು ವಿವರಿಸೋಣ.`,
          keyword: 'NEW CHAPTER',
        },
      ],
    });
  }

  // 2. Opening Topic & Sub-Topics Overview Explanation BEFORE Deep Concept Scenes
  const fallbackOverviewEn =
    domain?.introSummary
      ? `${domain.introSummary} In this lesson on "${mainTopic}", we will clearly explain ${effectiveSubs.join(', ')}.`
      : `Welcome ${studentShort}! Today we are learning "${mainTopic}". It explains how ${effectiveSubs.join(', ')} work together step by step with clear everyday examples.`;
  const overviewEn = researched?.overviewExplanationEn?.trim() || fallbackOverviewEn;
  const overviewKn =
    researched?.overviewExplanationKn?.trim() ||
    `ಸ್ವಾಗತ ${studentShort}! ಇಂದು ನಾವು "${mainTopic}" ಹಾಗೂ ಅದರ ಮುಖ್ಯ ಉಪವಿಷಯಗಳಾದ ${effectiveSubs.join(', ')} ಕುರಿತು ವಿವರವಾಗಿ ಕಲಿಯೋಣ.`;
  const overviewStudentEn =
    researched?.overviewStudentReactionEn?.trim() ||
    `${teacherShort} Teacher! Having the big picture of "${mainTopic}" and its sub-topics (${effectiveSubs.slice(0, 3).join(', ')}) makes me excited for a quick warm-up check!`;
  const overviewStudentKn =
    researched?.overviewStudentReactionKn?.trim() ||
    `${teacherShort} ಟೀಚರ್! "${mainTopic}" ನ ಸಂಪೂರ್ಣ ಪರಿಚಯ ಈಗ ಸ್ಪಷ್ಟವಾಗಿದೆ. ಚಿಕ್ಕ ಪ್ರಶ್ನೆಗಳಿಗೆ ನಾನು ಸಿದ್ಧ!`;

  blueprints.push({
    sectionType: 'Hook',
    title: `Topic Overview: ${mainTopic}`,
    keyword: 'TOPIC INTRO',
    emotion: 'Warm & Encouraging',
    camera: 'Balanced studio wide-to-medium push-in',
    action: `Teacher ${teacherShort} explaining the Main Topic "${mainTopic}" and Sub-Topics before deep dive`,
    turns: [
      {
        speaker: 'primary',
        textEn: adaptSentenceForAge(overviewEn, params.ageGroup),
        textKn: overviewKn,
        keyword: 'TOPIC INTRO',
      },
      {
        speaker: 'secondary',
        textEn: adaptSentenceForAge(overviewStudentEn, params.ageGroup),
        textKn: overviewStudentKn,
        keyword: 'OVERVIEW',
      },
    ],
  });

  // 3. 1 to 2 Intro Warm-Up Quiz / Fill-in-the-Blank Checks based on the Opening Explanation
  const introChecks: ResearchedCheckItem[] =
    researched?.introWarmupChecks?.length
      ? researched.introWarmupChecks.slice(0, 2)
      : [
          {
            type: 'mcq',
            question: `Based on our introduction, which sub-topics are part of "${mainTopic}" today?`,
            options: [
              effectiveSubs.slice(0, 2).join(' & '),
              'Unrelated outer space rocks',
              'Random calendar dates',
              'Silent movie subtitles',
            ],
            answer: effectiveSubs.slice(0, 2).join(' & '),
            explanation: `We just introduced ${effectiveSubs.join(', ')} as the core pillars of "${mainTopic}".`,
          },
          {
            type: 'fill_blank',
            question: `Our chapter "${mainTopic}" connects ${effectiveSubs[0]} step by step using _____ examples.`,
            answer: 'real-world',
            explanation: `Every lesson connects "${mainTopic}" to real-world observations before solving practice problems.`,
          },
        ];

  introChecks.forEach((chk, idx) => {
    blueprints.push(
      buildInteractiveCheckBlueprint({
        titlePrefix: idx === 0 ? 'Intro Warm-Up Quiz' : 'Intro Fill in the Blank',
        subTopic: mainTopic,
        check: chk,
        studentShort,
      })
    );
  });

  // 4. Deep Sub-Topic Explanations + 2 to 3 In-Between Quiz & Fill-in-the-Blank Checkpoints
  const researchedSubs = researched?.subTopicLessons || [];
  let inBetweenChecksAdded = 0;
  const maxInBetweenChecks = Math.min(3, Math.max(2, modules.length));

  for (let idx = 0; idx < modules.length; idx++) {
    const mod = modules[idx];
    const rSub = researchedSubs[idx];
    const matchingDoc = docSections[idx];
    const docSnippet = matchingDoc ? summarizeDocSentence(matchingDoc.content, 165) : '';

    const subTitle = rSub?.subTopic || mod.title;
    const subKeyword = rSub?.keyword || mod.keyword;
    const teacherExplEn =
      rSub?.teacherExplanationEn ||
      (docSnippet ? `Now look at ${subTitle}: ${docSnippet}` : mod.teacherEn);
    const teacherExplKn =
      rSub?.teacherExplanationKn || (docSnippet ? `${subTitle}: ${docSnippet}` : mod.teacherKn);
    const studentRespEn = rSub?.studentResponseEn || mod.studentEn;
    const studentRespKn = rSub?.studentResponseKn || mod.studentKn;

    blueprints.push({
      sectionType: idx === 0 ? 'Introduction' : 'Main Concept',
      title: `${idx + 1}. ${subTitle}`,
      keyword: subKeyword,
      emotion: 'Focused & Encouraging',
      camera: idx % 2 === 0 ? 'Balanced 3/4 classroom medium shot' : 'Slow lateral pan across green board',
      action: `Teacher ${teacherShort} explaining sub-topic "${subTitle}" with grounded facts while Student ${studentShort} interacts`,
      turns: [
        {
          speaker: 'primary',
          textEn: adaptSentenceForAge(teacherExplEn, params.ageGroup),
          textKn: teacherExplKn,
          keyword: subKeyword,
        },
        {
          speaker: 'secondary',
          textEn: adaptSentenceForAge(studentRespEn, params.ageGroup),
          textKn: studentRespKn,
          keyword: 'STUDENT ASK',
        },
      ],
    });

    // Place 2–3 in-between Quiz / Fill-in-the-Blank checkpoints after explained sub-topics
    const remainingSubs = modules.length - 1 - idx;
    const neededLater = maxInBetweenChecks - inBetweenChecksAdded;
    const shouldInsertCheck =
      inBetweenChecksAdded < maxInBetweenChecks &&
      (idx === 0 || idx === modules.length - 1 || remainingSubs < neededLater || idx % 2 === 1);

    if (shouldInsertCheck) {
      inBetweenChecksAdded += 1;
      const defaultCheck: ResearchedCheckItem =
        inBetweenChecksAdded % 2 === 0
          ? {
              type: 'fill_blank',
              question: mod.blankPrompt,
              answer: mod.blankAnswer,
              explanation: mod.blankExplanation,
            }
          : {
              type: 'mcq',
              question: mod.quizQuestion,
              options: mod.quizOptions,
              answer: mod.quizAnswer,
              explanation: mod.quizExplanation,
            };
      const chosenCheck = rSub?.inVideoCheck || defaultCheck;
      blueprints.push(
        buildInteractiveCheckBlueprint({
          titlePrefix: chosenCheck.type === 'fill_blank' ? 'Fill in the Blank' : 'In-Lesson Quiz',
          subTopic: subTitle,
          check: chosenCheck,
          studentShort,
        })
      );
    }
  }

  // Ensure at least 2 in-between Quiz / Fill-in-the-Blank checks even when only 1 sub-topic was provided
  const primaryResearched = researchedSubs[0];
  const primaryMod = modules[0];
  blueprints.push({
    sectionType: 'Real-World Example',
    title: `Real-World Action: ${mainTopic}`,
    keyword: 'REAL WORLD',
    emotion: 'Delighted Discovery',
    camera: 'Wide collaborative discovery view',
    action: 'Demonstrating how the researched chapter concepts appear in everyday life',
    turns: [
      {
        speaker: 'primary',
        textEn: adaptSentenceForAge(
          primaryResearched?.realWorldExampleEn || primaryMod.exampleEn,
          params.ageGroup
        ),
        textKn: primaryResearched?.realWorldExampleKn || primaryMod.exampleKn,
        keyword: 'REAL WORLD',
      },
      {
        speaker: 'secondary',
        textEn: `Now whenever I see "${mainTopic}" around me, I can clearly explain ${effectiveSubs.slice(0, 2).join(' and ')} to my friends!`,
        textKn: `ಈಗ ನನ್ನ ಸುತ್ತಮುತ್ತ "${mainTopic}" ನೋಡಿದಾಗೆಲ್ಲಾ ನನ್ನ ಸ್ನೇಹಿತರಿಗೆ ವಿವರಿಸಬಲ್ಲೆ!`,
        keyword: 'AHA MOMENT',
      },
    ],
  });

  if (inBetweenChecksAdded < 2) {
    const checkMod = modules[modules.length - 1];
    blueprints.push(
      buildInteractiveCheckBlueprint({
        titlePrefix: 'Fill in the Blank',
        subTopic: checkMod.title,
        check: {
          type: 'fill_blank',
          question: checkMod.blankPrompt,
          answer: checkMod.blankAnswer,
          explanation: checkMod.blankExplanation,
        },
        studentShort,
      })
    );
  }

  // 5. Complete End-of-Video Chapter Summary
  const subSummaryList = effectiveSubs.slice(0, 5).join(', ');
  const summaryTextEn =
    researched?.lessonSummary?.trim() ||
    `Let us summarize our chapter "${mainTopic}"! Today we explored ${subSummaryList} step by step with visual examples and interactive checks.`;
  blueprints.push({
    sectionType: 'Conclusion',
    title: `Complete Summary: ${mainTopic}`,
    keyword: 'SUMMARY',
    emotion: 'Proud & Inspiring',
    camera: 'Smooth pull-back classroom view',
    action: 'Teacher and Student reviewing the full chapter summary on the green chalkboard',
    turns: [
      {
        speaker: 'primary',
        textEn: adaptSentenceForAge(summaryTextEn, params.ageGroup),
        textKn: `ಈಗ ನಮ್ಮ "${mainTopic}" ಪಾಠದ ಸಂಪೂರ್ಣ ಸಾರಾಂಶ ನೋಡೋಣ! ಇಂದು ನಾವು ${subSummaryList} ಕಲಿತಿದ್ದೇವೆ.`,
        keyword: 'SUMMARY',
      },
      {
        speaker: 'secondary',
        textEn: adaptSentenceForAge(
          `Thank you ${teacherShort} Teacher! Every sub-topic in "${mainTopic}" makes complete sense now!`,
          params.ageGroup
        ),
        textKn: `ಧನ್ಯವಾದಗಳು ${teacherShort} ಟೀಚರ್! "${mainTopic}" ನ ಪ್ರತಿಯೊಂದು ಉಪವಿಷಯವೂ ಈಗ ಸ್ಪಷ್ಟವಾಗಿದೆ!`,
        keyword: 'MASTERED',
      },
    ],
  });

  // 6. Ending Home Assignment Scene (20-40 DIFFERENT questions & answers saved in Admin Panel)
  blueprints.push({
    sectionType: 'Call to Action',
    title: `Home Assignment (${hwTargetCount} Questions)`,
    keyword: 'HOME ASSIGNMENT',
    emotion: 'Celebratory',
    camera: 'Clean centered studio sign-off',
    action: `Displaying Home Assignment heading on Smartboard with ${hwTargetCount} fresh Q&A stored in Admin Panel`,
    turns: [
      {
        speaker: 'primary',
        textEn: `Time for your Home Assignment on "${mainTopic}"! We have prepared ${hwTargetCount} brand-new Quiz, Fill-in-the-Blank, and Q&A questions—every single one different from today’s video—saved with complete answers in the Admin Panel as Word & PDF!`,
        textKn: `"${mainTopic}" ಪಾಠದ ಹೋಂ ಅಸೈನ್‌ಮೆಂಟ್ ಸಮಯ! ವೀಡಿಯೊದಲ್ಲಿ ಕೇಳಿದ ಪ್ರಶ್ನೆಗಳಿಗಿಂತ ಭಿನ್ನವಾದ ${hwTargetCount} ಹೊಸ ಪ್ರಶ್ನೋತ್ತರಗಳು ಉತ್ತರ ಸಹಿತ ಅಡ್ಮಿನ್ ಪ್ಯಾನೆಲ್‌ನಲ್ಲಿ Word ಮತ್ತು PDF ರೂಪದಲ್ಲಿ ಲಭ್ಯವಿವೆ!`,
        keyword: 'HOME ASSIGNMENT',
      },
      {
        speaker: 'secondary',
        textEn: `Awesome! I will solve all ${hwTargetCount} Home Assignment questions before our next chapter revision! Keep learning with NATTON SkillX Junior!`,
        textKn: `ಸೂಪರ್! ಮುಂದಿನ ಪಾಠದ ಮೊದಲು ಎಲ್ಲಾ ${hwTargetCount} ಹೋಂ ಅಸೈನ್‌ಮೆಂಟ್ ಪ್ರಶ್ನೆಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸುತ್ತೇನೆ! NATTON SkillX Junior ಜೊತೆ ಕಲಿಯುತ್ತಿರಿ!`,
        keyword: 'HOME ASSIGNMENT',
      },
    ],
  });

  const avgSec = Math.max(4, Math.round(params.durationSec / blueprints.length));

  return blueprints.map((bp, idx) => {
    const env = NATTON_ENVIRONMENTS[idx % NATTON_ENVIRONMENTS.length];
    const isLast = idx === blueprints.length - 1;
    const allocatedSec = isLast
      ? Math.max(4, params.durationSec - avgSec * (blueprints.length - 1))
      : bp.sectionType === 'Interactive Question'
        ? Math.max(7, avgSec)
        : avgSec;

    const finalTurns = twoWay ? bp.turns : [bp.turns[0]];
    const combinedEn = finalTurns.map((t) => t.textEn).join(' ');
    const combinedKn = finalTurns.map((t) => t.textKn).join(' ');

    const structuredPrompt = {
      characterIdentity: twoWay
        ? `${teacher.name} (Teacher) + ${student.name} (Student)`
        : `${teacher.name} (${teacher.characterCode}, ${teacher.roleType})`,
      characterReference: teacher.referenceImage,
      characterClothing: `${teacher.clothing} (${teacher.clothingColors})`,
      environment: `${env.name} — NATTON Junior Future Learning World`,
      action: bp.action,
      emotion: bp.emotion,
      camera: bp.camera,
      lighting: `${env.lighting}, soft shadows, high-clarity cartoon rim light`,
      composition: `${params.aspectRatio} safe-area framed for ${template?.title || 'Chapter Lesson'}`,
      brandPalette: 'Primary Navy #071B4D, Bright Cyan #25B9E6, Turquoise #20C5D8, Orange #F47B32, Light #F5FAFD',
      animation: 'Teacher-Student BYJU\'S chalkboard dialogue with lip-sync',
      durationSec: allocatedSec,
      aspectRatio: params.aspectRatio,
      negativePrompt: teacher.negativePrompt || GLOBAL_NEGATIVE_PROMPT,
    };

    const visualPrompt = [
      `[${structuredPrompt.characterIdentity}]`,
      `Action: ${structuredPrompt.action}. Emotion: ${structuredPrompt.emotion}.`,
      `Environment: ${structuredPrompt.environment}.`,
      `Camera: ${structuredPrompt.camera}.`,
    ].join(' ');

    return {
      id: `scene-${idx + 1}`,
      order: idx + 1,
      sectionType: bp.sectionType,
      title: bp.title,
      narrationEn: combinedEn.slice(0, 1180),
      narrationKn: combinedKn.slice(0, 1180),
      dialogueTurns: finalTurns.slice(0, 10),
      subtitleKeyword: bp.keyword,
      visualPrompt,
      structuredPrompt,
      environmentImage: env.image,
      characterImage: teacher.referenceImage,
      cameraStyle: bp.camera,
      emotion: bp.emotion,
      transitionType: idx === 0 ? 'Crossfade' : idx % 2 === 0 ? 'Slide Cyan' : 'Crossfade',
      sfxCue:
        bp.sectionType === 'Hook'
          ? 'Spark'
          : bp.sectionType === 'Interactive Question'
            ? 'Pop'
            : bp.sectionType === 'Call to Action'
              ? 'Celebration'
              : 'Chime',
      durationSec: allocatedSec,
      status: 'Queued',
    };
  });
}

interface StudyFlavorExtras {
  vocabulary: StudyVocabularyItem[];
  funFact: string;
  activity: string;
  altQuestions: Array<{
    mcqQuestion: string;
    mcqOptions: [string, string, string, string];
    mcqAnswer: string;
    mcqExplanation: string;
    blankPrompt: string;
    blankAnswer: string;
    blankExplanation: string;
    shortQuestion: string;
    shortAnswer: string;
  }>;
}

function buildStudyExtras(
  mainTopic: string,
  modules: ConceptModule[],
  ageGroup: AgeGroup
): StudyFlavorExtras {
  const lower = `${mainTopic} ${modules.map((m) => m.title).join(' ')}`.toLowerCase();

  if (/\b(ai|artificial intelligence|machine learning|neural|vision)\b/i.test(lower)) {
    return {
      vocabulary: [
        { term: 'Training Data', meaning: 'Clean, labeled examples studied by an AI model to learn clues.' },
        { term: 'Pattern Recognition', meaning: 'Spotting repeating visual, sound, or number clues in new inputs.' },
        { term: 'Feedback Loop', meaning: 'Human or test feedback that helps AI fix wrong guesses.' },
        { term: 'Prediction', meaning: 'The educated best guess an AI model outputs from learned patterns.' },
      ],
      funFact:
        'Fun Fact: Modern vision AI can tell apart over 1,000 everyday fruits, animals, and objects in less than 20 milliseconds—faster than a single eye blink!',
      activity:
        'Classroom Activity: Draw 5 apples and 5 leaves on flashcards, label each one clearly, and test a classmate on sorting tricky shapes just like AI Training Data!',
      altQuestions: [
        {
          mcqQuestion: 'A weather AI predicts rain more accurately after studying 10 years of rainfall charts. What role did those charts play?',
          mcqOptions: ['Training data examples', 'Decoration posters', 'Battery chargers', 'Screen savers'],
          mcqAnswer: 'Training data examples',
          mcqExplanation: 'Past labeled weather charts act as training examples so AI spots seasonal rainfall clues.',
          blankPrompt: 'A well-trained AI model makes an educated output guess called a _____.',
          blankAnswer: 'prediction',
          blankExplanation: 'Models turn learned patterns into predictions on unseen inputs.',
          shortQuestion: 'Why might an AI model struggle if it only studied blurry, mislabeled pictures?',
          shortAnswer: 'Blurry or wrong labels teach the model misleading patterns, so it will make frequent errors on new data.',
        },
        {
          mcqQuestion: 'When an AI scanner recognizes handwriting on a postcard it has never seen before, what skill is it using?',
          mcqOptions: ['Pattern recognition', 'Random coin flipping', 'Copying file names only', 'Turning off pixels'],
          mcqAnswer: 'Pattern recognition',
          mcqExplanation: 'Matching curved strokes and letter shapes lets AI read unseen handwriting.',
          blankPrompt: 'Even after training finishes, _____ check AI outputs to keep tools safe, fair, and accurate.',
          blankAnswer: 'humans',
          blankExplanation: 'Human oversight keeps AI systems responsible, fair, and trustworthy.',
          shortQuestion: 'How is pattern recognition different from simply memorizing one single photo?',
          shortAnswer: 'Memorizing only matches exact copies, whereas pattern recognition applies general shape rules to brand-new photos.',
        },
      ],
    };
  }

  if (/\b(code|coding|program|python|loop|algorithm|scratch)\b/i.test(lower)) {
    return {
      vocabulary: [
        { term: 'Algorithm', meaning: 'A clear, ordered recipe of instructions to solve a task.' },
        { term: 'Sequence', meaning: 'Running steps in strict top-to-bottom order without skipping.' },
        { term: 'Loop', meaning: 'A repeating coding block that runs instructions multiple times automatically.' },
        { term: 'Debug', meaning: 'Finding and fixing small mistakes ("bugs") in a program.' },
      ],
      funFact:
        'Fun Fact: The first famous computer "bug" in 1947 was literally a real moth found stuck inside a relay switch at Harvard!',
      activity:
        'Classroom Activity: Write a 5-step "Make a Jam Sandwich" algorithm with your friend—swap Step 2 and Step 3 on purpose to see why sequence order matters!',
      altQuestions: [
        {
          mcqQuestion: 'Suppose you want a character to wave 8 times without writing the wave block 8 separate times. Which structure helps most?',
          mcqOptions: ['A repeat loop', 'Deleting the character', 'Changing font color', 'Renaming the laptop'],
          mcqAnswer: 'A repeat loop',
          mcqExplanation: 'A loop repeats the wave command cleanly for any chosen count.',
          blankPrompt: 'Finding and fixing errors inside computer instructions is called _____.',
          blankAnswer: 'debugging',
          blankExplanation: 'Programmers debug code step by step whenever a sequence behaves unexpectedly.',
          shortQuestion: 'Imagine your game sprite walks through walls. Which two coding ideas would fix it?',
          shortAnswer: 'Use a loop to keep checking position and an IF conditional to stop movement when touching a wall.',
        },
        {
          mcqQuestion: 'In an obstacle game, what happens when the rule "IF touching water THEN bounce back" runs inside a loop?',
          mcqOptions: ['The player bounces safely every time', 'The rule runs only before opening the game', 'The screen freezes permanently', 'Variables erase themselves'],
          mcqAnswer: 'The player bounces safely every time',
          mcqExplanation: 'Putting an IF check inside a loop keeps the safety rule active on every frame.',
          blankPrompt: 'Putting coding blocks in strict Step 1 -> Step 2 -> Step 3 order forms a _____.',
          blankAnswer: 'sequence',
          blankExplanation: 'Sequence order guarantees each action finishes before the next starts.',
          shortQuestion: 'Write an IF...THEN conditional rule for a traffic crossing light.',
          shortAnswer: 'IF pedestrian button is pressed, THEN wait for green timer and switch cars to Red safely.',
        },
      ],
    };
  }

  if (/\b(solar system|planet|sun|earth|mars|jupiter|moon|space|orbit|galaxy)\b/i.test(lower)) {
    return {
      vocabulary: [
        { term: 'Orbit', meaning: 'The curved path a planet or moon follows around a larger body.' },
        { term: 'Gravity', meaning: 'The invisible pull keeping planets orbiting the Sun and keeping us on Earth.' },
        { term: 'Gas Giant', meaning: 'Huge outer planets like Jupiter and Saturn made mostly of hydrogen and helium.' },
        { term: 'Goldilocks Zone', meaning: 'The comfortable orbit distance where temperatures allow liquid water.' },
      ],
      funFact:
        'Fun Fact: One day on planet Venus is actually longer than one full year on Venus because it spins extremely slowly!',
      activity:
        'Classroom Activity: Line up 8 classmates at scaled steps from a "Sun" lamp and spin together gently to observe how closer inner planets orbit much faster than outer giants!',
      altQuestions: [
        {
          mcqQuestion: 'Which massive object holds over 99% of all mass in our Solar System and lights every planet?',
          mcqOptions: ['The Sun', 'Mars', 'Halley’s Comet', 'Jupiter’s Moon'],
          mcqAnswer: 'The Sun',
          mcqExplanation: 'The Sun is the central star whose gravity and warmth shape the entire Solar System.',
          blankPrompt: 'Jupiter, Saturn, Uranus, and Neptune are outer giant planets located beyond the _____ belt.',
          blankAnswer: 'asteroid',
          blankExplanation: 'The rocky asteroid belt orbits between Mars and Jupiter, dividing inner and outer planets.',
          shortQuestion: 'Why does Mercury complete a year around the Sun in 88 Earth days while Neptune takes 165 years?',
          shortAnswer: 'Mercury orbits much closer to the Sun on a shorter track and feels stronger gravitational speed.',
        },
        {
          mcqQuestion: 'If astronomers discover an icy planet far beyond Neptune, what kind of temperatures would it likely have?',
          mcqOptions: ['Extremely freezing', 'Hotter than lava', 'Same as desert noon', 'Warm rainforest climate'],
          mcqAnswer: 'Extremely freezing',
          mcqExplanation: 'Sunlight weakens dramatically at far outer distances in space.',
          blankPrompt: 'A curved path followed by Earth around the Sun is known as an _____.',
          blankAnswer: 'orbit',
          blankExplanation: 'Every planet follows a nearly circular elliptical orbit.',
          shortQuestion: 'Contrast rocky inner planets with outer gas giants in two clear points.',
          shortAnswer: 'Inner planets are smaller with solid rock surfaces; outer giants are huge with deep gas atmospheres and rings.',
        },
      ],
    };
  }

  if (/\b(plant|photosynthesis|leaf|leaves|chlorophyll|seed|botany|water cycle|rain|evaporation|condensation)\b/i.test(lower)) {
    return {
      vocabulary: [
        { term: 'Chlorophyll', meaning: 'The bright green pigment in leaves that traps sunlight energy.' },
        { term: 'Stomata', meaning: 'Microscopic breathing pores under leaves that take in carbon dioxide.' },
        { term: 'Condensation', meaning: 'Cooling water vapor turning back into tiny liquid cloud droplets.' },
        { term: 'Glucose', meaning: 'Natural sugar food made by leaves during photosynthesis.' },
      ],
      funFact:
        'Fun Fact: A single large leafy tree can release enough fresh oxygen in one sunny day for up to two people to breathe!',
      activity:
        'Classroom Activity: Place a clear dry jar upside down over a small potted leaf in morning sunlight for 1 hour—spot tiny condensation mist drops inside!',
      altQuestions: [
        {
          mcqQuestion: 'Suppose a green potted leaf is kept inside a dark cupboard for 4 days without light. What stops first inside the leaf?',
          mcqOptions: ['Sunlight capture for food-making', 'Root growth in outer clouds', 'Ocean salt formation', 'Magnetic compass spin'],
          mcqAnswer: 'Sunlight capture for food-making',
          mcqExplanation: 'Without light reaching chlorophyll, the plant cannot power photosynthesis.',
          blankPrompt: 'Roots drink water from soil while tiny leaf pores breathe in _____ gas from the air.',
          blankAnswer: 'carbon dioxide',
          blankExplanation: 'Plants combine water and carbon dioxide using sunlight energy to produce sugar food.',
          shortQuestion: 'Trace what happens to a raindrop from a warm puddle all the way up into a white cloud and back to a plant.',
          shortAnswer: 'Solar warmth evaporates the puddle into vapor, cools it into cloud condensation, and precipitation waters plant roots again.',
        },
        {
          mcqQuestion: 'Wait—you take a cold steel water bottle out of the fridge and tiny water beads appear outside it. Which water cycle step is this?',
          mcqOptions: ['Condensation', 'Boiling', 'Digestion', 'Root absorption'],
          mcqAnswer: 'Condensation',
          mcqExplanation: 'Invisible air vapor cools against the cold steel and condenses into liquid drops—just like clouds!',
          blankPrompt: 'When liquid droplets inside heavy clouds fall back down to Earth as rain or snow, it is called _____.',
          blankAnswer: 'precipitation',
          blankExplanation: 'Precipitation returns fresh water across rivers, forests, and farms.',
          shortQuestion: 'Why do humans and animals depend directly on plant photosynthesis even though we do not have chlorophyll?',
          shortAnswer: 'Photosynthesis produces both the oxygen we breathe and the plant sugars at the base of food chains.',
        },
      ],
    };
  }

  if (/\b(fraction|math|geometry|angle|decimal|multiply|division|number|algebra)\b/i.test(lower)) {
    return {
      vocabulary: [
        { term: 'Fraction', meaning: 'A number showing equal parts of one whole unit.' },
        { term: 'Numerator', meaning: 'Top number counting how many equal parts are taken.' },
        { term: 'Denominator', meaning: 'Bottom number telling total equal slices in the whole.' },
        { term: 'Equivalent Fractions', meaning: 'Different fractions representing the exact same value, like 1/2 and 2/4.' },
      ],
      funFact:
        'Fun Fact: Ancient Egyptians wrote nearly all fractions with "1" on top (unit fractions) when sharing bread and measuring pyramid blocks!',
      activity:
        'Classroom Activity: Fold two identical strips of paper—one into halves (1/2) and one into quarters (2/4)—then hold them side by side to prove equivalent fractions match in length!',
      altQuestions: [
        {
          mcqQuestion: 'If Maya eats 3 slices out of a paratha cut into 6 equal pieces, which fraction represents the uneaten slices left on the plate?',
          mcqOptions: ['3/6 (half left)', '6/3', '1/6', '5/6'],
          mcqAnswer: '3/6 (half left)',
          mcqExplanation: '6 total slices minus 3 eaten leaves 3 out of 6 equal slices—equivalent to 1/2!',
          blankPrompt: 'Multiplying both numerator and denominator by 2 changes 1/3 into the equivalent fraction _____.',
          blankAnswer: '2/6',
          blankExplanation: 'Scaling top and bottom equally keeps the overall proportion unchanged.',
          shortQuestion: 'Which slice is larger: 1/4 of a chocolate bar or 1/8 of the exact same bar? Explain why.',
          shortAnswer: '1/4 is larger because cutting one bar into 4 equal pieces gives bigger slices than cutting it into 8 smaller pieces.',
        },
        {
          mcqQuestion: 'A baker pours two 1/4 cups of sugar into a bowl. How much of a full cup is in the bowl now?',
          mcqOptions: ['2/4 or 1/2 cup', '1/8 cup', '2 full cups', '3/4 cup'],
          mcqAnswer: '2/4 or 1/2 cup',
          mcqExplanation: 'Two quarters equal one half of the whole measuring cup.',
          blankPrompt: 'In the fraction 4/7, the number 4 is the numerator and 7 is the _____.',
          blankAnswer: 'denominator',
          blankExplanation: 'The denominator defines how many equal slices divide one whole.',
          shortQuestion: 'Why is 3/4 greater than 3/5 without even using decimals?',
          shortAnswer: 'Both take 3 slices, and fourths are wider pieces than fifths when sharing the same whole.',
        },
      ],
    };
  }

  // Universal Study Deck practice synthesizer for any custom topic/sub-topics
  return {
    vocabulary: modules.slice(0, 4).map((m, idx) => ({
      term: m.title,
      meaning: adaptSentenceForAge(
        `Core Concept #${idx + 1} in ${mainTopic}: connects key principles to visible real-world results.`,
        ageGroup
      ),
    })),
    funFact: `Discovery Spotlight: Every big idea in "${mainTopic}" combines simple building blocks (${modules.map((m) => m.title).slice(0, 3).join(', ')}) you can observe around you every day!`,
    activity: `Hands-On Try-It Activity: Pick "${modules[0]?.title || mainTopic}" and sketch a 3-box storyboard showing Cause -> Rule -> Real-World Result, then explain it to a family member!`,
    altQuestions: modules.map((m, idx) => ({
      mcqQuestion: `Study Check ${idx + 1}: Suppose a classmate asks how "${m.title}" applies outside the textbook in "${mainTopic}". Which explanation fits best?`,
      mcqOptions: [
        `${m.title} links cause and rule to produce a real observable result`,
        `${m.title} works only inside blank notebooks`,
        'It depends purely on luck without patterns',
        'It has no connection to the rest of the chapter',
      ],
      mcqAnswer: `${m.title} links cause and rule to produce a real observable result`,
      mcqExplanation: `Practicing real-world links ensures lasting mastery of ${m.title}.`,
      blankPrompt: `When reviewing "${mainTopic}" on your study sheet, key concept "${m.title}" turns classroom clues into _____ applications.`,
      blankAnswer: 'real-world',
      blankExplanation: `Relating ${m.title} to everyday scenes strengthens recall during tests.`,
      shortQuestion: `Create one fresh everyday example of "${m.title}" from "${mainTopic}" not mentioned in the video.`,
      shortAnswer: `${m.title} appears whenever we observe step-by-step cause and effect connected to ${mainTopic}.`,
    })),
  };
}

export function generateChapterHomeworkPack(params: {
  projectId: string;
  projectName: string;
  mainTopic: string;
  subTopics: string[];
  previousLesson?: PreviousLessonContext;
  teacherName: string;
  studentName: string;
  ageGroup: AgeGroup;
  language: VideoLanguage;
  researchedData?: GroundedResearchPayload;
  scenes?: SceneItem[];
}): HomeworkPack {
  const researched = params.researchedData;
  const mainTopic = (params.mainTopic || params.projectName || researched?.mainTopic || 'Educational Lesson').trim();
  const domain = pickDomainMatch(mainTopic, params.subTopics);
  const effectiveSubs =
    params.subTopics.length > 0
      ? params.subTopics
      : researched?.subTopics?.length
        ? researched.subTopics
        : domain?.modules.map((m) => m.title) || [`Core Idea of ${mainTopic}`, `Everyday Application`];
  const modules = effectiveSubs.map((sub, idx) =>
    buildModuleForSubTopic(mainTopic, sub, idx, domain, params.ageGroup)
  );

  // Track every question asked inside the video so Home Assignment & Study Deck NEVER repeat video questions
  const inVideoKeys = new Set<string>();
  researched?.introWarmupChecks?.forEach((chk) => {
    if (chk.question) inVideoKeys.add(normalizeQuestionFingerprint(chk.question));
  });
  researched?.subTopicLessons?.forEach((sub) => {
    if (sub.inVideoCheck?.question) {
      inVideoKeys.add(normalizeQuestionFingerprint(sub.inVideoCheck.question));
    }
  });
  (params.scenes || []).forEach((sc) => {
    if (sc.sectionType === 'Interactive Question') {
      const promptTurn = sc.dialogueTurns?.[0]?.textEn || sc.narrationEn || '';
      if (promptTurn) {
        inVideoKeys.add(normalizeQuestionFingerprint(promptTurn));
      }
      sc.dialogueTurns?.forEach((t) => {
        if (t.textEn) inVideoKeys.add(normalizeQuestionFingerprint(t.textEn));
      });
    }
  });

  const isAskedInVideo = (questionText: string): boolean => {
    const fp = normalizeQuestionFingerprint(questionText);
    if (!fp) return true;
    if (inVideoKeys.has(fp)) return true;
    for (const vidKey of inVideoKeys) {
      if (fp.length >= 18 && (vidKey.includes(fp) || fp.includes(vidKey))) {
        return true;
      }
    }
    return false;
  };

  const studyConceptNotes: StudyConceptNote[] =
    researched?.subTopicLessons?.length
      ? researched.subTopicLessons.map((sub) => ({
          subTopic: sub.subTopic,
          keyPoint: sub.keyword,
          teacherExplanation: sub.teacherExplanationEn,
          realWorldExample: sub.realWorldExampleEn,
        }))
      : modules.map((mod) => ({
          subTopic: mod.title,
          keyPoint: mod.keyword,
          teacherExplanation: mod.teacherEn,
          realWorldExample: mod.exampleEn,
        }));

  const extras = buildStudyExtras(mainTopic, modules, params.ageGroup);
  const vocabList = researched?.vocabulary?.length ? researched.vocabulary : extras.vocabulary;

  const items: HomeworkQuestionItem[] = [];
  const seenHwKeys = new Set<string>();
  const pushUniqueHwItem = (candidate: HomeworkQuestionItem) => {
    if (items.length >= 40) return;
    const fp = normalizeQuestionFingerprint(candidate.question);
    if (!fp || seenHwKeys.has(fp) || isAskedInVideo(candidate.question)) return;
    seenHwKeys.add(fp);
    items.push(candidate);
  };

  // 1. Primary source: Gemini Google-researched Home Assignment items (distinct from video checks)
  (researched?.homeAssignmentItems || []).forEach((item, idx) => {
    pushUniqueHwItem({
      ...item,
      id: item.id || `hw_ai_${idx + 1}`,
    });
  });

  // 2. Include alternate question bank items only if fewer than 24 questions so far
  if (items.length < 24) {
    extras.altQuestions.forEach((alt, idx) => {
      if (items.length >= 24) return;
      const subTitle = modules[idx % modules.length]?.title || mainTopic;
      pushUniqueHwItem({
        id: `hw_alt_mcq_${idx + 1}`,
        type: 'mcq',
        subTopic: subTitle,
        question: alt.mcqQuestion,
        options: alt.mcqOptions,
        answer: alt.mcqAnswer,
        explanation: alt.mcqExplanation,
      });
      if (items.length < 24) {
        pushUniqueHwItem({
          id: `hw_alt_blank_${idx + 1}`,
          type: 'fill_blank',
          subTopic: subTitle,
          question: alt.blankPrompt,
          answer: alt.blankAnswer,
          explanation: alt.blankExplanation,
        });
      }
      if (items.length < 24) {
        pushUniqueHwItem({
          id: `hw_alt_qa_${idx + 1}`,
          type: 'short_qa',
          subTopic: subTitle,
          question: alt.shortQuestion,
          answer: alt.shortAnswer,
          explanation: `Review "${subTitle}" inside "${mainTopic}".`,
        });
      }
    });
  }

  // 3. Include module short Q&As and non-video module checks if still below 24
  if (items.length < 24) {
    modules.forEach((mod, idx) => {
      if (items.length >= 24) return;
      pushUniqueHwItem({
        id: `hw_mod_qa_${idx + 1}`,
        type: 'short_qa',
        subTopic: mod.title,
        question: mod.shortQuestion,
        answer: mod.shortAnswer,
        explanation: `Review "${mod.title}" from the classroom summary.`,
      });
      if (items.length < 24) {
        pushUniqueHwItem({
          id: `hw_mod_mcq_${idx + 1}`,
          type: 'mcq',
          subTopic: mod.title,
          question: mod.quizQuestion,
          options: mod.quizOptions,
          answer: mod.quizAnswer,
          explanation: mod.quizExplanation,
        });
      }
      if (items.length < 24) {
        pushUniqueHwItem({
          id: `hw_mod_blank_${idx + 1}`,
          type: 'fill_blank',
          subTopic: mod.title,
          question: mod.blankPrompt,
          answer: mod.blankAnswer,
          explanation: mod.blankExplanation,
        });
      }
    });
  }

  // 4. Add Revision Bridge question if chained from a previous chapter
  if (params.previousLesson?.topic) {
    pushUniqueHwItem({
      id: `hw_rev_${Date.now().toString().slice(-4)}`,
      type: 'short_qa',
      subTopic: `Revision Link: ${params.previousLesson.topic}`,
      question: `How does our previous chapter "${params.previousLesson.topic}" connect with today’s chapter "${mainTopic}"?`,
      answer: `"${params.previousLesson.topic}" built the core understanding needed to explore ${effectiveSubs.join(', ')} inside "${mainTopic}".`,
      explanation: 'Remember to revise connected chapters together before tomorrow’s class!',
    });
  }

  // 5. Guarantee strictly 20 to 40 distinct questions (top up to 24 if fewer than 24)
  const targetMinCount = 24;
  let round = 0;
  while (items.length < targetMinCount && round < 20) {
    const mod = modules[round % modules.length];
    const subName = studyConceptNotes[round % studyConceptNotes.length]?.subTopic || mod.title;
    const vocab = vocabList[round % Math.max(1, vocabList.length)];
    const patternIndex = round % 4;

    if (patternIndex === 0) {
      pushUniqueHwItem({
        id: `hw_ext_mcq_${round + 1}`,
        type: 'mcq',
        subTopic: subName,
        question: `Practice Check #${items.length + 1}: When studying "${subName}" in "${mainTopic}", what best explains why ${vocab?.term || subName} matters?`,
        options: [
          vocab?.meaning || `It explains the core working principle behind ${subName}.`,
          'It only appears when the chapter is skipped.',
          'It has no effect on everyday observations.',
          'It replaces all other sub-topics completely.',
        ],
        answer: vocab?.meaning || `It explains the core working principle behind ${subName}.`,
        explanation: `Understanding "${vocab?.term || subName}" clarifies how "${mainTopic}" behaves in real situations.`,
      });
    } else if (patternIndex === 1) {
      const termAnswer = vocab?.term || subName;
      pushUniqueHwItem({
        id: `hw_ext_blank_${round + 1}`,
        type: 'fill_blank',
        subTopic: subName,
        question: `Home Practice #${items.length + 1}: In "${mainTopic}", "${vocab?.meaning || `a core mechanism of ${subName}`}" describes the key term _____.`,
        answer: termAnswer,
        explanation: `"${termAnswer}" is an essential vocabulary concept for mastering ${subName}.`,
      });
    } else if (patternIndex === 2) {
      const note = studyConceptNotes[round % studyConceptNotes.length];
      pushUniqueHwItem({
        id: `hw_ext_qa_${round + 1}`,
        type: 'short_qa',
        subTopic: subName,
        question: `Application Q#${items.length + 1}: Explain in your own words how "${subName}" demonstrates "${mainTopic}" in an everyday scene.`,
        answer: note?.realWorldExample || `${subName} can be observed whenever "${mainTopic}" produces a visible step-by-step outcome in daily life.`,
        explanation: `Connecting "${subName}" to real-life observation reinforces long-term recall.`,
      });
    } else {
      const nextSub = effectiveSubs[(round + 1) % effectiveSubs.length] || mainTopic;
      pushUniqueHwItem({
        id: `hw_ext_link_${round + 1}`,
        type: 'short_qa',
        subTopic: subName,
        question: `Synthesis Q#${items.length + 1}: Compare how "${subName}" works alongside "${nextSub}" within "${mainTopic}".`,
        answer:
          subName === nextSub
            ? `"${subName}" serves as a foundational pillar of "${mainTopic}" supporting both theory and practical use.`
            : `"${subName}" establishes key principles that directly reinforce "${nextSub}" across "${mainTopic}".`,
        explanation: `Comparing sub-topics builds complete chapter mastery for exams.`,
      });
    }
    round += 1;
  }

  const finalHomeworkItems = items.slice(0, 40);

  // Build Study & Practice Deck items (SAME chapter concepts, DIFFERENT from video checks)
  const studyPracticeItems: HomeworkQuestionItem[] = [];
  const seenStudyKeys = new Set<string>();
  const pushStudyItem = (candidate: HomeworkQuestionItem) => {
    const fp = normalizeQuestionFingerprint(candidate.question);
    if (!fp || seenStudyKeys.has(fp) || isAskedInVideo(candidate.question)) return;
    seenStudyKeys.add(fp);
    studyPracticeItems.push(candidate);
  };

  (researched?.studyPracticeItems || []).forEach((item, idx) => {
    pushStudyItem({ ...item, id: item.id || `study_ai_${idx + 1}` });
  });

  if (studyPracticeItems.length < 3) {
    modules.forEach((mod, idx) => {
      const alt = extras.altQuestions[idx % extras.altQuestions.length];
      pushStudyItem({
        id: `study_mcq_${idx + 1}`,
        type: 'mcq',
        subTopic: mod.title,
        question: alt.mcqQuestion,
        options: alt.mcqOptions,
        answer: alt.mcqAnswer,
        explanation: alt.mcqExplanation,
      });
      pushStudyItem({
        id: `study_blank_${idx + 1}`,
        type: 'fill_blank',
        subTopic: mod.title,
        question: alt.blankPrompt,
        answer: alt.blankAnswer,
        explanation: alt.blankExplanation,
      });
      pushStudyItem({
        id: `study_qa_${idx + 1}`,
        type: 'short_qa',
        subTopic: mod.title,
        question: alt.shortQuestion,
        answer: alt.shortAnswer,
        explanation: `Study Deck Challenge based on "${mod.title}" in "${mainTopic}".`,
      });
    });
  }

  const lessonSummary = [
    researched?.lessonSummary?.trim() ||
      domain?.introSummary ||
      `In "${mainTopic}", ${params.teacherName} and ${params.studentName} explored how core principles work together through visual chalkboard examples.`,
    `Sub-Topics Covered: ${effectiveSubs.join(', ')}.`,
    params.previousLesson?.topic
      ? `Revision Continuity: Opened by revising "${params.previousLesson.topic}" before connecting to "${mainTopic}".`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const now = new Date().toISOString();
  return {
    id: `hw_${params.projectId}`,
    projectId: params.projectId,
    projectName: params.projectName || mainTopic,
    mainTopic,
    subTopics: effectiveSubs,
    ...(params.previousLesson?.id ? { previousProjectId: params.previousLesson.id } : {}),
    ...(params.previousLesson?.topic ? { previousTopic: params.previousLesson.topic } : {}),
    teacherName: params.teacherName,
    studentName: params.studentName,
    ageGroup: params.ageGroup,
    language: params.language,
    lessonSummary,
    items: finalHomeworkItems,
    studyConceptNotes,
    studyVocabulary: vocabList,
    studyFunFact: researched?.funFact || extras.funFact,
    studyActivity: researched?.activity || extras.activity,
    studyPracticeItems,
    ...(researched?.sources?.length ? { researchSources: researched.sources } : {}),
    completedForNextDay: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function ensureStudyDeckFields(pack: HomeworkPack): HomeworkPack {
  if (
    pack.studyPracticeItems &&
    pack.studyPracticeItems.length > 0 &&
    pack.studyConceptNotes &&
    pack.studyConceptNotes.length > 0
  ) {
    return pack;
  }
  const fresh = generateChapterHomeworkPack({
    projectId: pack.projectId,
    projectName: pack.projectName,
    mainTopic: pack.mainTopic,
    subTopics: pack.subTopics,
    previousLesson: pack.previousTopic
      ? { id: pack.previousProjectId, topic: pack.previousTopic }
      : undefined,
    teacherName: pack.teacherName,
    studentName: pack.studentName,
    ageGroup: pack.ageGroup,
    language: pack.language,
  });
  return {
    ...pack,
    studyConceptNotes: pack.studyConceptNotes?.length ? pack.studyConceptNotes : fresh.studyConceptNotes,
    studyVocabulary: pack.studyVocabulary?.length ? pack.studyVocabulary : fresh.studyVocabulary,
    studyFunFact: pack.studyFunFact || fresh.studyFunFact,
    studyActivity: pack.studyActivity || fresh.studyActivity,
    studyPracticeItems: pack.studyPracticeItems?.length
      ? pack.studyPracticeItems
      : fresh.studyPracticeItems,
  };
}

export function generateInteractiveCharacterReply(params: {
  userMessage: string;
  topic: string;
  characterName: string;
  ageGroup: AgeGroup;
}): { replyEn: string; replyKn: string; keyword: string } {
  const q = params.userMessage.trim();
  const cleanTopic = params.topic.trim() || 'Smart Learning';
  const shortChar = params.characterName.split('(')[0].trim() || 'Chiku';
  const lower = q.toLowerCase();
  const domain = pickDomainMatch(`${q} ${cleanTopic}`);
  const firstMod = domain?.modules[0];

  if (/\b(hello|hi|hey|namaste|namaskara)\b/i.test(lower)) {
    return {
      replyEn: `Hello student! I am ${shortChar}. Ask me anything about ${cleanTopic} and we can solve it together on our green board!`,
      replyKn: `ನಮಸ್ಕಾರ! ನಾನು ${shortChar}. ${cleanTopic} ಬಗ್ಗೆ ನಿಮಗೆ ಅನಿಸುವ ಯಾವುದೇ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ!`,
      keyword: 'HELLO',
    };
  }
  if (/\b(why|how|what|explain|example|meaning)\b/i.test(lower)) {
    const core = adaptSentenceForAge(
      firstMod?.teacherEn ||
        `In ${cleanTopic}, every step connects a simple cause to a visible everyday result.`,
      params.ageGroup
    );
    const coreKn = firstMod?.teacherKn || `${cleanTopic} ನಲ್ಲಿ ಪ್ರತಿಯೊಂದು ಹಂತವೂ ಸ್ಪಷ್ಟ ಫಲಿತಾಂಶ ನೀಡುತ್ತದೆ.`;
    return {
      replyEn: `Great question! ${core} Want to try a quick quiz check next?`,
      replyKn: `ಅದ್ಭುತ ಪ್ರಶ್ನೆ! ${coreKn}`,
      keyword: firstMod?.keyword || 'DISCOVER',
    };
  }
  if (/\b(quiz|test|game|challenge|question|blank|homework)\b/i.test(lower)) {
    const quizQ = firstMod?.quizQuestion || `What is the most important clue inside ${cleanTopic}?`;
    const quizA = firstMod?.quizAnswer || `Observing patterns step by step.`;
    return {
      replyEn: `Quick challenge! ${quizQ} ... Think! Ready? The answer is: ${quizA}!`,
      replyKn: `ಚಿಕ್ಕ ರಸಪ್ರಶ್ನೆ! ${quizQ} ... ಸರಿಯಾದ ಉತ್ತರ: ${quizA}!`,
      keyword: 'QUIZ TIME',
    };
  }
  if (/\b(thank|thanks|awesome|cool|nice|good|super)\b/i.test(lower)) {
    return {
      replyEn: `You are most welcome! Don’t forget to complete your mixed homework on ${cleanTopic} for tomorrow’s revision!`,
      replyKn: `ಧನ್ಯವಾದಗಳು! ನಾಳಿನ ಪುನರಾವರ್ತನೆಗಾಗಿ ${cleanTopic} ಹೋಂವರ್ಕ್ ಪೂರ್ಣಗೊಳಿಸಲು ಮರೆಯಬೇಡಿ!`,
      keyword: 'GREAT JOB',
    };
  }

  return {
    replyEn: `I love your curiosity about "${q.slice(0, 60)}"! In ${cleanTopic}, linking previous concepts with hands-on homework questions helps you master it fast!`,
    replyKn: `ನಿಮ್ಮ ಆಲೋಚನೆ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ${cleanTopic} ನಲ್ಲಿ ಪ್ರಶ್ನೋತ್ತರಗಳ ಅಭ್ಯಾಸದಿಂದ ನೀವು ಬೇಗ ಕಲಿಯಬಹುದು!`,
    keyword: 'CURIOUS',
  };
}

export function buildOutputFileName(projectName: string, episodeNumber?: number): string {
  const safeName =
    (projectName || 'Educational_Video')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Lesson';
  const ep = episodeNumber ? `Episode_${String(episodeNumber).padStart(2, '0')}` : 'Episode_01';
  const dateStr = new Date().toISOString().slice(0, 10);
  return `NATTON_Junior_${safeName}_${ep}_${dateStr}.mp4`;
}
