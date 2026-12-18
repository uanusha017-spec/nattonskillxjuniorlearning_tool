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
  SceneItem,
  SceneSectionType,
  VideoLanguage,
} from '../types/studio.ts';

interface TopicKnowledge {
  match: RegExp;
  hookEn: string;
  hookKn: string;
  hookCoEn: string;
  hookCoKn: string;
  introEn: string;
  introKn: string;
  introCoEn: string;
  introCoKn: string;
  concepts: Array<{
    title: string;
    en: string;
    kn: string;
    coEn: string;
    coKn: string;
    keyword: string;
  }>;
  exampleEn: string;
  exampleKn: string;
  exampleCoEn: string;
  exampleCoKn: string;
  questionEn: string;
  questionKn: string;
  questionCoEn: string;
  questionCoKn: string;
  conclusionEn: string;
  conclusionKn: string;
  conclusionCoEn: string;
  conclusionCoKn: string;
}

const TOPIC_KNOWLEDGE_BASE: TopicKnowledge[] = [
  {
    match: /\b(ai|artificial intelligence|machine learning|neural|chatbot|vision)\b/i,
    hookEn: 'Have you ever wondered how a computer can recognize a cat or answer your question?',
    hookKn: 'ಕಂಪ್ಯೂಟರ್ ಹೇಗೆ ಚಿತ್ರಗಳನ್ನು ಗುರುತಿಸುತ್ತದೆ ಮತ್ತು ನಿಮ್ಮ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸುತ್ತದೆ ಎಂದು ನೀವು ಯೋಚಿಸಿದ್ದೀರಾ?',
    hookCoEn: 'Ooh, yes! How does a computer actually learn things if it does not have a human brain?',
    hookCoKn: 'ಹೌದು! ಮನುಷ್ಯರಂತೆ ಮೆದುಳಿಲ್ಲದೆ ಕಂಪ್ಯೂಟರ್ ಹೇಗೆ ಕಲಿಯುತ್ತದೆ?',
    introEn: 'Artificial Intelligence helps computers learn patterns from examples, just like a helpful friend!',
    introKn: 'Artificial Intelligence ಅಂದರೆ ಯಂತ್ರಗಳು ಉದಾಹರಣೆಗಳಿಂದ ಮಾದರಿಗಳನ್ನು ಕಲಿಯುವ ತಂತ್ರಜ್ಞಾನ!',
    introCoEn: 'That sounds awesome! So it spots clues and patterns to solve tricky problems.',
    introCoKn: 'ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ಅಂದರೆ ಅದು ಸುಳಿವುಗಳನ್ನು ಗಮನಿಸಿ ಸಮಸ್ಯೆ ಪರಿಹರಿಸುತ್ತದೆ.',
    concepts: [
      {
        title: 'Learning from Examples',
        en: 'AI studies thousands of pictures and words to spot clever patterns all by itself.',
        kn: 'AI ಸಾವಿರಾರು ಚಿತ್ರಗಳು ಮತ್ತು ಪದಗಳನ್ನು ನೋಡಿ ಮಾದರಿಗಳನ್ನು ಕಲಿಯುತ್ತದೆ.',
        coEn: 'Just like when I practice puzzles every day and get faster at spotting the pieces!',
        coKn: 'ನಾನು ಪ್ರತಿದಿನ ಪಜಲ್ ಅಭ್ಯಾಸ ಮಾಡಿದಂತೆ ಅದು ವೇಗವಾಗಿ ಕಲಿಯುತ್ತದೆ!',
        keyword: 'PATTERNS',
      },
      {
        title: 'Smart Predictions',
        en: 'Once trained, AI uses what it learned to guess the next word, spot objects, or help doctors.',
        kn: 'ಕಲಿತ ನಂತರ AI ಮುಂದಿನ ಪದವನ್ನು ಊಹಿಸಲು ಮತ್ತು ವೈದ್ಯರಿಗೆ ಸಹಾಯ ಮಾಡಲು ನೆರವಾಗುತ್ತದೆ.',
        coEn: 'Wait—can AI also help keep classrooms fun and safe for kids?',
        coKn: 'AI ತರಗತಿಗಳನ್ನು ಮಕ್ಕಳಿಗೆ ಸುರಕ್ಷಿತ ಮತ್ತು ಮೋಜಿನದಾಗಿ ಮಾಡಲು ಸಹಾಯ ಮಾಡುತ್ತದೆಯೇ?',
        keyword: 'LEARN',
      },
      {
        title: 'Safe & Responsible AI',
        en: 'Absolutely! Humans always guide AI so technology stays kind, fair, accurate, and safe.',
        kn: 'ಖಂಡಿತ! ತಂತ್ರಜ್ಞಾನ ಸುರಕ್ಷಿತ ಮತ್ತು ನ್ಯಾಯಸಮ್ಮತವಾಗಿರುವಂತೆ ಮನುಷ್ಯರು ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತಾರೆ.',
        coEn: 'Humans are the real captains of technology!',
        coKn: 'ಮನುಷ್ಯರೇ ತಂತ್ರಜ್ಞಾನದ ನಿಜವಾದ ನಾಯಕರು!',
        keyword: 'SAFETY',
      },
    ],
    exampleEn: 'Notice how YouTube recommends science videos you enjoy? That is AI spotting helpful patterns!',
    exampleKn: 'YouTube ನಿಮಗೆ ಇಷ್ಟವಾಗುವ ವಿಜ್ಞಾನ ವೀಡಿಯೊಗಳನ್ನು ಸೂಚಿಸುವುದು AI ಮಾದರಿ ಕಲಿಕೆಯ ಉದಾಹರಣೆ!',
    exampleCoEn: 'Whoa, I thought it was magic—now I know it is smart pattern learning!',
    exampleCoKn: 'ಅರೆ ವಾಹ್! ಅದು ಮ್ಯಾಜಿಕ್ ಅಲ್ಲ, ಸ್ಮಾರ್ಟ್ ಪ್ಯಾಟರ್ನ್ ಕಲಿಕೆ ಎಂದು ಈಗ ಗೊತ್ತಾಯಿತು!',
    questionEn: 'Quick question for both of you! What helpful job would you teach a friendly AI robot?',
    questionKn: 'ಒಂದು ಪ್ರಶ್ನೆ! ಸ್ನೇಹಪರ AI ರೋಬೋಟ್‌ಗೆ ನೀವು ಯಾವ ಸಹಾಯಕ ಕೆಲಸವನ್ನು ಕಲಿಸುತ್ತೀರಿ?',
    questionCoEn: 'I would teach my robot to organize homework and remind me to water my plants!',
    questionCoKn: 'ನಾನು ನನ್ನ ರೋಬೋಟ್‌ಗೆ ಹೋಂವರ್ಕ್ ಜೋಡಿಸಲು ಮತ್ತು ಗಿಡಗಳಿಗೆ ನೀರು ಹಾಕಲು ಕಲಿಸುತ್ತೇನೆ!',
    conclusionEn: 'AI is a wonderful learning partner—and curious minds like you shape how it helps the world.',
    conclusionKn: 'AI ಒಂದು ಅದ್ಭುತ ಕಲಿಕಾ ಸಂಗಾತಿ ಮತ್ತು ನಿಮ್ಮ ಕುತೂಹಲವೇ ಭವಿಷ್ಯವನ್ನು ರೂಪಿಸುತ್ತದೆ.',
    conclusionCoEn: 'Let us keep asking great questions every single day!',
    conclusionCoKn: 'ಪ್ರತಿ ದಿನವೂ ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳುತ್ತಾ ಕಲಿಯೋಣ!',
  },
  {
    match: /\b(code|coding|program|python|loop|algorithm|scratch)\b/i,
    hookEn: 'What happens if you give a robot instructions in the wrong order?',
    hookKn: 'ನೀವು ರೋಬೋಟ್‌ಗೆ ಸೂಚನೆಗಳನ್ನು ತಪ್ಪು ಕ್ರಮದಲ್ಲಿ ನೀಡಿದರೆ ಏನಾಗುತ್ತದೆ?',
    hookCoEn: 'Haha, it might put jelly on the outside of the sandwich instead of inside!',
    hookCoKn: 'ಹಹ, ಅದು ಸ್ಯಾಂಡ್‌ವಿಚ್ ಒಳಗೆ ಬದಲು ಹೊರಗೆ ಜಾಮ್ ಹಚ್ಚಬಹುದು!',
    introEn: 'Coding is writing clear, step-by-step instructions so computers and robots know what to do.',
    introKn: 'Coding ಅಂದರೆ ಕಂಪ್ಯೂಟರ್ ಮತ್ತು ರೋಬೋಟ್‌ಗಳಿಗೆ ಸ್ಪಷ್ಟ ಹಂತ-ಹಂತದ ಸೂಚನೆಗಳನ್ನು ಬರೆಯುವುದು.',
    introCoEn: 'So coding is basically writing a super-clear recipe for our digital friends!',
    introCoKn: 'ಅಂದರೆ ಕೋಡಿಂಗ್ ನಮ್ಮ ಡಿಜಿಟಲ್ ಸ್ನೇಹಿತರಿಗಾಗಿ ಬರೆಯುವ ಸ್ಪಷ್ಟ ಪಾಕವಿಧಾನದಂತಿದೆ!',
    concepts: [
      {
        title: 'Step-by-Step Sequences',
        en: 'Every program starts with an ordered sequence, one clear action after another.',
        kn: 'ಪ್ರತಿಯೊಂದು ಪ್ರೋಗ್ರಾಂ ಕ್ರಮಬದ್ಧ ಹಂತಗಳಿಂದ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ.',
        coEn: 'Step one: pick up the block. Step two: place it gently on top!',
        coKn: 'ಹಂತ ಒಂದು: ಬ್ಲಾಕ್ ಎತ್ತಿ. ಹಂತ ಎರಡು: ಮೇಲಿಡಿ!',
        keyword: 'SEQUENCE',
      },
      {
        title: 'Loops Save Time',
        en: 'Loops let a computer repeat a helpful action smoothly without writing it ten times.',
        kn: 'Loops ಕಂಪ್ಯೂಟರ್‌ಗೆ ಒಂದೇ ಕೆಲಸವನ್ನು ಸುಲಭವಾಗಿ ಪುನರಾವರ್ತಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
        coEn: 'That saves so much typing when I build animations and games!',
        coKn: 'ಇದರಿಂದ ನಾನು ಆಟಗಳು ಮತ್ತು ಅನಿಮೇಷನ್ ಮಾಡುವಾಗ ಸಮಯ ಉಳಿಯುತ್ತದೆ!',
        keyword: 'LOOPS',
      },
    ],
    exampleEn: 'Imagine programming a helper robot to water five classroom plants using one neat loop.',
    exampleKn: 'ಒಂದು ಲೂಪ್ ಬಳಸಿ ತರಗತಿಯ ಐದು ಗಿಡಗಳಿಗೆ ನೀರು ಹಾಕುವ ರೋಬೋಟ್ ಅನ್ನು ಕಲ್ಪಿಸಿಕೊಳ್ಳಿ.',
    exampleCoEn: 'Repeat five times: move forward, pour water, smile!',
    exampleCoKn: 'ಐದು ಬಾರಿ ಪುನರಾವರ್ತಿಸಿ: ಮುಂದೆ ಹೋಗಿ, ನೀರು ಹಾಕಿ, ನಗಿರಿ!',
    questionEn: 'Can you spot an action you repeat every morning like a coding loop?',
    questionKn: 'ಪ್ರತಿ ಬೆಳಗ್ಗೆ ನೀವು ಪುನರಾವರ್ತಿಸುವ ಒಂದು ದಿನಚರಿಯ ಉದಾಹರಣೆ ಹೇಳಬಲ್ಲಿರಾ?',
    questionCoEn: 'Brushing my teeth up and down—every single morning loop!',
    questionCoKn: 'ಪ್ರತಿ ಬೆಳಗ್ಗೆ ಹಲ್ಲು ಉಜ್ಜುವುದು ನನ್ನ ದಿನಚರಿಯ ಲೂಪ್!',
    conclusionEn: 'When you learn coding, you become an inventor who builds your own interactive worlds.',
    conclusionKn: 'ನೀವು ಕೋಡಿಂಗ್ ಕಲಿತಾಗ ಹೊಸ ಡಿಜಿಟಲ್ ಜಗತ್ತನ್ನು ನಿರ್ಮಿಸುವವರಾಗುತ್ತೀರಿ.',
    conclusionCoEn: 'And any bug is just a puzzle waiting to be solved!',
    conclusionCoKn: 'ಮತ್ತು ಪ್ರತಿ ದೋಷವೂ ಬಗೆಹರಿಸಲು ಕಾಯುತ್ತಿರುವ ಒಂದು ಒಗಟು!',
  },
  {
    match: /\b(internet|network|web|wifi|data)\b/i,
    hookEn: 'How does a video travel across oceans to reach your screen in less than a second?',
    hookKn: 'ಒಂದು ವೀಡಿಯೊ ಸಮುದ್ರಗಳನ್ನು ದಾಟಿ ಕ್ಷಣಾರ್ಧದಲ್ಲಿ ನಿಮ್ಮ ಪರದೆಗೆ ಹೇಗೆ ಬರುತ್ತದೆ?',
    hookCoEn: 'Wait, do videos fly through the air like tiny paper airplanes?',
    hookCoKn: 'ವೀಡಿಯೊಗಳು ಚಿಕ್ಕ ಕಾಗದದ ವಿಮಾನಗಳಂತೆ ಗಾಳಿಯಲ್ಲಿ ಹಾರಿ ಬರುತ್ತವೆಯೇ?',
    introEn: 'The internet works like a giant network of super-fast roads connecting computers worldwide.',
    introKn: 'Internet ಅಂದರೆ ಪ್ರಪಂಚದಾದ್ಯಂತ ಕಂಪ್ಯೂಟರ್‌ಗಳನ್ನು ಜೋಡಿಸುವ ವೇಗದ ರಸ್ತೆಗಳ ಜಾಲವಾಗಿದೆ.',
    introCoEn: 'Awesome! And what carries the videos along those fast roads?',
    introCoKn: 'ಅದ್ಭುತ! ಆ ವೇಗದ ರಸ್ತೆಗಳಲ್ಲಿ ವೀಡಿಯೊಗಳನ್ನು ಏನು ಕೊಂಡೊಯ್ಯುತ್ತದೆ?',
    concepts: [
      {
        title: 'Tiny Data Packets',
        en: 'Every message breaks into tiny digital packets that zoom along fiber cables and Wi-Fi waves.',
        kn: 'ಪ್ರತಿ ಸಂದೇಶವೂ ಚಿಕ್ಕ ಪ್ಯಾಕೆಟ್‌ಗಳಾಗಿ ವಿಭಜನೆಯಾಗಿ ವೇಗವಾಗಿ ಪ್ರಯಾಣಿಸುತ್ತದೆ.',
        coEn: 'And then my tablet puts all the puzzle packets right back together!',
        coKn: 'ನಂತರ ನನ್ನ ಟ್ಯಾಬ್ಲೆಟ್ ಎಲ್ಲಾ ಪ್ಯಾಕೆಟ್‌ಗಳನ್ನು ಮತ್ತೆ ಒಂದಾಗಿ ಜೋಡಿಸುತ್ತದೆ!',
        keyword: 'PACKETS',
      },
      {
        title: 'Smart Routers Direct Traffic',
        en: 'Routers act like friendly traffic guides so every packet reaches the exact right screen.',
        kn: 'Routers ಸರಿಯಾದ ಸಾಧನಕ್ಕೆ ಮಾಹಿತಿಯನ್ನು ತಲುಪಿಸುವ ಮಾರ್ಗದರ್ಶಕರಂತೆ ಕೆಲಸ ಮಾಡುತ್ತವೆ.',
        coEn: 'No wonder my lesson arrives so fast without getting lost!',
        coKn: 'ಅದಕ್ಕೇ ನನ್ನ ಪಾಠ ದಾರಿ ತಪ್ಪದೆ ಇಷ್ಟು ವೇಗವಾಗಿ ಬರುತ್ತದೆ!',
        keyword: 'CONNECT',
      },
    ],
    exampleEn: 'Just like postcards carry a home address, every data packet carries an address label.',
    exampleKn: 'ಪತ್ರದ ಮೇಲೆ ವಿಳಾಸವಿರುವಂತೆ ಪ್ರತಿ ಡೇಟಾ ಪ್ಯಾಕೆಟ್ ಸಹ ವಿಳಾಸ ಹೊಂದಿರುತ್ತದೆ.',
    exampleCoEn: 'Special delivery straight to our classroom screen!',
    exampleCoKn: 'ನಮ್ಮ ತರಗತಿಯ ಪರದೆಗೆ ವಿಶೇಷ ತಲುಪುವಿಕೆ!',
    questionEn: 'Who would you send a kind learning message to across the internet today?',
    questionKn: 'ಇಂದು ನೀವು ಇಂಟರ್ನೆಟ್ ಮೂಲಕ ಯಾರಿಗೆ ಒಳ್ಳೆಯ ಕಲಿಕಾ ಸಂದೇಶ ಕಳುಹಿಸುತ್ತೀರಿ?',
    questionCoEn: 'I want to send a science quiz to my best friend across town!',
    questionCoKn: 'ನಾನು ನನ್ನ ಸ್ನೇಹಿತನಿಗೆ ವಿಜ್ಞಾನ ರಸಪ್ರಶ್ನೆ ಕಳುಹಿಸುತ್ತೇನೆ!',
    conclusionEn: 'Understanding the internet helps us stay curious, kind, and safe digital citizens.',
    conclusionKn: 'ಇಂಟರ್ನೆಟ್ ತಿಳಿದುಕೊಳ್ಳುವುದು ನಮ್ಮನ್ನು ಜಾಣ ಡಿಜಿಟಲ್ ನಾಗರಿಕರನ್ನಾಗಿ ಮಾಡುತ್ತದೆ.',
    conclusionCoEn: 'Connected and learning together!',
    conclusionCoKn: 'ಒಟ್ಟಾಗಿ ಸಂಪರ್ಕಿತರಾಗಿ ಕಲಿಯೋಣ!',
  },
  {
    match: /\b(robot|robotics|sensor|motor|automation)\b/i,
    hookEn: 'Imagine a friendly robot helping doctors and students inside a busy school!',
    hookKn: 'ಶಾಲೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡುವ ಸ್ನೇಹಪರ ರೋಬೋಟ್ ಅನ್ನು ಊಹಿಸಿಕೊಳ್ಳಿ!',
    hookCoEn: 'Cool! How does a robot know where the desks are so it does not bump into them?',
    hookCoKn: 'ಸೂಪರ್! ಮೇಜುಗಳಿಗೆ ತಾಕದಂತೆ ರೋಬೋಟ್‌ಗೆ ದಾರಿ ಹೇಗೆ ಗೊತ್ತಾಗುತ್ತದೆ?',
    introEn: 'Robotics combines smart engineering, sensors, and code so machines move safely.',
    introKn: 'Robotics ಅಂದರೆ ಸೆನ್ಸರ್‌ಗಳು, ಮೋಟಾರ್‌ಗಳು ಮತ್ತು ಕೋಡಿಂಗ್ ಸೇರಿ ಯಂತ್ರಗಳು ಸುರಕ್ಷಿತವಾಗಿ ಚಲಿಸುವುದು.',
    introCoEn: 'So sensors are the eyes and ears, and code is the helper guide!',
    introCoKn: 'ಅಂದರೆ ಸೆನ್ಸರ್‌ಗಳು ಕಣ್ಣು ಕಿವಿಗಳಂತೆ, ಕೋಡಿಂಗ್ ಮಾರ್ಗದರ್ಶಿಯಂತೆ!',
    concepts: [
      {
        title: 'Sensors Act Like Eyes and Ears',
        en: 'Robots use distance, light, and touch sensors to understand what is right in front of them.',
        kn: 'ರೋಬೋಟ್‌ಗಳು ತಮ್ಮ ಸುತ್ತಲಿನ ವಸ್ತುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸೆನ್ಸರ್‌ಗಳನ್ನು ಬಳಸುತ್ತವೆ.',
        coEn: 'Like bats using sound echoes—distance sensors bounce signals to check space!',
        coKn: 'ಬಾವಲಿಗಳಂತೆ ದೂರದ ಸೆನ್ಸರ್‌ಗಳು ಜಾಗವನ್ನು ಅಳೆಯುತ್ತವೆ!',
        keyword: 'SENSORS',
      },
      {
        title: 'Motors Create Smooth Motion',
        en: 'Motors turn electrical energy into smooth movement so robots can wave, roll, or carry.',
        kn: 'ಮೋಟಾರ್‌ಗಳು ವಿದ್ಯುತ್ ಶಕ್ತಿಯನ್ನು ಚಲನೆಯಾಗಿ ಪರಿವರ್ತಿಸಿ ರೋಬೋಟ್ ಚಲಿಸುವಂತೆ ಮಾಡುತ್ತವೆ.',
        coEn: 'Let us wave hello with our servo motors!',
        coKn: 'ನಮ್ಮ ಮೋಟಾರ್‌ಗಳಿಂದ ಹಲೋ ಹೇಳೋಣ!',
        keyword: 'MOTION',
      },
    ],
    exampleEn: 'Hospital helper robots deliver clean medicine trays gently without bumping into anyone.',
    exampleKn: 'ಆಸ್ಪತ್ರೆಯ ರೋಬೋಟ್‌ಗಳು ಯಾರಿಗೂ ತಾಕದಂತೆ ಔಷಧಿಗಳನ್ನು ತಲುಪಿಸುತ್ತವೆ.',
    exampleCoEn: 'Teamwork between humans and robots makes everything safer!',
    exampleCoKn: 'ಮನುಷ್ಯರು ಮತ್ತು ರೋಬೋಟ್‌ಗಳ ಸಹಕಾರ ಎಲ್ಲವನ್ನೂ ಸುರಕ್ಷಿತವಾಗಿಸುತ್ತದೆ!',
    questionEn: 'If you built a classroom robot, what sensor would you give it first?',
    questionKn: 'ನೀವು ತರಗತಿಗಾಗಿ ರೋಬೋಟ್ ನಿರ್ಮಿಸಿದರೆ ಮೊದಲು ಯಾವ ಸೆನ್ಸರ್ ನೀಡುತ್ತೀರಿ?',
    questionCoEn: 'A voice microphone sensor so we can talk and learn together!',
    questionCoKn: 'ನಾವು ಒಟ್ಟಾಗಿ ಮಾತನಾಡಿ ಕಲಿಯಲು ಧ್ವನಿ ಮೈಕ್ರೋಫೋನ್ ಸೆನ್ಸರ್!',
    conclusionEn: 'Robots work best as partners that amplify human kindness, curiosity, and teamwork.',
    conclusionKn: 'ರೋಬೋಟ್‌ಗಳು ಮನುಷ್ಯರ ಸೃಜನಶೀಲತೆ ಮತ್ತು ಸಹಕಾರಕ್ಕೆ ಉತ್ತಮ ಸಂಗಾತಿಗಳಾಗಿವೆ.',
    conclusionCoEn: 'Ready to build our own mini robot ideas!',
    conclusionCoKn: 'ನಮ್ಮದೇ ಪುಟ್ಟ ರೋಬೋಟ್ ಕಲ್ಪನೆಗಳನ್ನು ನಿರ್ಮಿಸಲು ಸಿದ್ಧ!',
  },
];

function adaptSentenceForAge(text: string, ageGroup: AgeGroup): string {
  if (ageGroup === '4-6') {
    return text
      .replace(/Artificial Intelligence/g, 'Smart AI')
      .replace(/computational/gi, 'smart')
      .replace(/architecture/gi, 'design');
  }
  return text;
}

function selectTopicKnowledge(topic: string): TopicKnowledge {
  const found = TOPIC_KNOWLEDGE_BASE.find((item) => item.match.test(topic));
  if (found) return found;

  const cleanTopic = topic.trim() || 'Smart Future Skills';
  return {
    match: /.*/,
    hookEn: `Have you ever asked how ${cleanTopic} shapes the world around us?`,
    hookKn: `${cleanTopic} ನಮ್ಮ ಸುತ್ತಲಿನ ಜಗತ್ತನ್ನು ಹೇಗೆ ಬದಲಾಯಿಸುತ್ತದೆ ಎಂದು ನೀವು ಯೋಚಿಸಿದ್ದೀರಾ?`,
    hookCoEn: `I am so curious! Can you show us how ${cleanTopic} actually works?`,
    hookCoKn: `ನನಗೆ ತುಂಬಾ ಕುತೂಹಲವಿದೆ! ${cleanTopic} ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ ತೋರಿಸುವಿರಾ?`,
    introEn: `Today we explore ${cleanTopic} together with clear visuals and fun real-world ideas.`,
    introKn: `ಇಂದು ನಾವು ${cleanTopic} ವಿಷಯವನ್ನು ಸುಲಭ ಉದಾಹರಣೆಗಳೊಂದಿಗೆ ಒಟ್ಟಾಗಿ ಕಲಿಯೋಣ.`,
    introCoEn: `Yay! Breaking big ideas into simple steps makes learning super easy.`,
    introCoKn: `ವಾಹ್! ದೊಡ್ಡ ವಿಷಯಗಳನ್ನು ಸರಳ ಹಂತಗಳಲ್ಲಿ ಕಲಿಯುವುದು ತುಂಬಾ ಸುಲಭ.`,
    concepts: [
      {
        title: `Core Idea of ${cleanTopic}`,
        en: `${cleanTopic} starts with careful observation and breaking big puzzles into simple steps.`,
        kn: `${cleanTopic} ಕುತೂಹಲ ಮತ್ತು ಸರಳ ಹಂತಗಳಿಂದ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ.`,
        coEn: `Aha! One small clue leads right to the next discovery!`,
        coKn: `ಆಹಾ! ಒಂದು ಚಿಕ್ಕ ಸುಳಿವು ಮುಂದಿನ ಆವಿಷ್ಕಾರಕ್ಕೆ ದಾರಿ ತೋರುತ್ತದೆ!`,
        keyword: 'EXPLORE',
      },
      {
        title: `How ${cleanTopic} Works`,
        en: `When we connect simple building blocks together, ${cleanTopic} creates everyday solutions.`,
        kn: `ಸರಳ ಭಾಗಗಳನ್ನು ಒಟ್ಟಿಗೆ ಜೋಡಿಸಿದಾಗ ${cleanTopic} ಅದ್ಭುತ ಪರಿಹಾರಗಳನ್ನು ನೀಡುತ್ತದೆ.`,
        coEn: `Just like snapping bright LEGO bricks into an awesome invention!`,
        coKn: `ಬಣ್ಣದ ಬ್ಲಾಕ್‌ಗಳನ್ನು ಜೋಡಿಸಿ ಹೊಸ ಆವಿಷ್ಕಾರ ಮಾಡಿದಂತೆ!`,
        keyword: 'CREATE',
      },
    ],
    exampleEn: `Think about your classroom or playground—you can spot ${cleanTopic} in action right there!`,
    exampleKn: `ನಿಮ್ಮ ಶಾಲೆ ಅಥವಾ ಆಟದ ಮೈದಾನದಲ್ಲಿ ${cleanTopic} ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ ನೋಡಬಹುದು!`,
    exampleCoEn: `I am going to look for examples on my walk home today!`,
    exampleCoKn: `ಇಂದು ಮನೆಗೆ ಹೋಗುವ ದಾರಿಯಲ್ಲಿ ನಾನು ಉದಾಹರಣೆಗಳನ್ನು ಹುಡುಕುತ್ತೇನೆ!`,
    questionEn: `What is one exciting experiment you want to try with ${cleanTopic}?`,
    questionKn: `${cleanTopic} ಬಳಸಿ ನೀವು ಪ್ರಯತ್ನಿಸಲು ಬಯಸುವ ಒಂದು ಹೊಸ ಪ್ರಾಜೆಕ್ಟ್ ಯಾವುದು?`,
    questionCoEn: `I want to build a mini model and explain it to my friends!`,
    questionCoKn: `ನಾನು ಒಂದು ಚಿಕ್ಕ ಮಾದರಿಯನ್ನು ನಿರ್ಮಿಸಿ ಸ್ನೇಹಿತರಿಗೆ ವಿವರಿಸಲು ಬಯಸುತ್ತೇನೆ!`,
    conclusionEn: `Every discovery in ${cleanTopic} begins with one curious question and joyful practice.`,
    conclusionKn: `${cleanTopic} ನಲ್ಲಿನ ಪ್ರತಿಯೊಂದು ಆವಿಷ್ಕಾರವೂ ಕುತೂಹಲದ ಪ್ರಶ್ನೆಯಿಂದ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ.`,
    conclusionCoEn: `Ask, explore, and create together!`,
    conclusionCoKn: `ಕೇಳಿ, ಅನ್ವೇಷಿಸಿ ಮತ್ತು ಒಟ್ಟಾಗಿ ನಿರ್ಮಿಸಿ!`,
  };
}

export function getSceneCountForDuration(durationSec: number): number {
  if (durationSec <= 20) return 4;
  if (durationSec <= 40) return 5;
  if (durationSec <= 55) return 6;
  if (durationSec <= 75) return 8;
  if (durationSec <= 105) return 11;
  if (durationSec <= 150) return 14;
  if (durationSec <= 240) return 22;
  return Math.min(40, Math.max(28, Math.round(durationSec / 10)));
}

export interface DocumentSourceSection {
  heading: string;
  content: string;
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

export function generateScenePlan(params: {
  topic: string;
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
}): SceneItem[] {
  const character =
    params.character ||
    DEFAULT_CHARACTERS.find((c) => c.isMascot) ||
    DEFAULT_CHARACTERS[0];
  const secondary =
    params.secondaryCharacter ||
    DEFAULT_CHARACTERS.find((c) => c.id !== character.id) ||
    DEFAULT_CHARACTERS[1];
  const twoWay = params.twoWayDialogueEnabled !== false;

  const docSections = (params.sourceSections || []).filter(
    (s) => s.heading?.trim() && s.content?.trim()
  );
  const docTitle = (params.sourceTitle || params.topic).trim();

  const knowledge = selectTopicKnowledge(params.topic);
  const template = VIDEO_TEMPLATES.find((t) => t.id === params.templateId);
  const targetScenes =
    docSections.length > 0
      ? Math.min(18, Math.max(getSceneCountForDuration(params.durationSec), docSections.length + 3))
      : getSceneCountForDuration(params.durationSec);

  const baseSections: Array<{
    sectionType: SceneSectionType;
    title: string;
    en: string;
    kn: string;
    coEn: string;
    coKn: string;
    keyword: string;
    emotion: string;
    camera: string;
    action: string;
  }> = [];

  if (docSections.length > 0) {
    const firstSummary = summarizeDocSentence(docSections[0].content, 150);
    baseSections.push({
      sectionType: 'Hook',
      title: `Exploring ${docTitle}`,
      en: adaptSentenceForAge(
        `Hey explorers! Today we are diving into "${docTitle}". ${firstSummary}`,
        params.ageGroup
      ),
      kn: `ನಮಸ್ಕಾರ ಗೆಳೆಯರೇ! ಇಂದು ನಾವು "${docTitle}" ಬಗ್ಗೆ ಸುಲಭವಾಗಿ ಕಲಿಯೋಣ!`,
      coEn: adaptSentenceForAge(
        `Ooh, that looks super interesting! Walk us through each key idea step by step!`,
        params.ageGroup
      ),
      coKn: `ಅರೆ ವಾಹ್! ಪ್ರತಿಯೊಂದು ಮುಖ್ಯ ಅಂಶವನ್ನು ಹಂತ-ಹಂತವಾಗಿ ತಿಳಿಸಿಕೊಡಿ!`,
      keyword: 'DISCOVER',
      emotion: 'Excited & Curious',
      camera: 'Gentle push-in medium close-up',
      action: 'Introducing the uploaded lesson slides with animated curiosity sparks',
    });

    const usableDocCount = Math.max(1, targetScenes - 3);
    for (let i = 0; i < usableDocCount; i++) {
      const src = docSections[i % docSections.length];
      const snippet = summarizeDocSentence(src.content, 175);
      const kwToken =
        src.heading
          .replace(/[^a-zA-Z0-9\s]/g, ' ')
          .trim()
          .split(/\s+/)
          .find((w) => w.length >= 4)
          ?.toUpperCase() || `PART ${i + 1}`;

      const coResponses = [
        `Oh, I get it now! So "${src.heading}" helps explain how everything connects together!`,
        `Wait—that makes "${src.heading}" so easy to picture! What comes next in our lesson?`,
        `Awesome explanation! Kids can remember "${src.heading}" right away with that clear idea!`,
      ];

      baseSections.push({
        sectionType: i === 0 ? 'Introduction' : 'Main Concept',
        title: src.heading.slice(0, 64),
        en: adaptSentenceForAge(`Let us look at ${src.heading}: ${snippet}`, params.ageGroup),
        kn: `${src.heading}: ${snippet}`,
        coEn: adaptSentenceForAge(coResponses[i % coResponses.length], params.ageGroup),
        coKn: `${src.heading} ತುಂಬಾ ಸುಲಭವಾಗಿ ಅರ್ಥವಾಗುವಂತಿದೆ! ಮುಂದಿನ ಭಾಗ ನೋಡೋಣವೇ?`,
        keyword: kwToken.slice(0, 14),
        emotion: 'Focused & Encouraging',
        camera: i % 2 === 0 ? 'Slow lateral pan with visual diagram' : 'Balanced 3/4 classroom medium shot',
        action: `Explaining "${src.heading}" with glowing NATTON visual lesson cards`,
      });
    }

    baseSections.push(
      {
        sectionType: 'Interactive Question',
        title: `Quick Recap on ${docTitle.slice(0, 40)}`,
        en: adaptSentenceForAge(
          `Pop quiz time! Which part of "${docTitle}" surprised you the most today?`,
          params.ageGroup
        ),
        kn: `ಚಿಕ್ಕ ಪ್ರಶ್ನೆ! "${docTitle}" ಪಾಠದಲ್ಲಿ ನಿಮಗೆ ಯಾವ ಅಂಶ ಹೆಚ್ಚು ಇಷ್ಟವಾಯಿತು?`,
        coEn: adaptSentenceForAge(
          `I loved "${docSections[0].heading}"—and you can ask us any question in the chat below!`,
          params.ageGroup
        ),
        coKn: `ನನಗೆ "${docSections[0].heading}" ತುಂಬಾ ಇಷ್ಟವಾಯಿತು! ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಕೆಳಗೆ ಕೇಳಿ!`,
        keyword: 'YOUR TURN',
        emotion: 'Playful Questioning',
        camera: 'Direct eye-level engagement shot',
        action: 'Smiling warmly with an animated quiz callout card',
      },
      {
        sectionType: 'Call to Action',
        title: 'NATTON SkillX Junior Outro',
        en: `Great job finishing "${docTitle}"! Keep learning and creating with NATTON SkillX Junior!`,
        kn: `ಅದ್ಭುತ! "${docTitle}" ಪಾಠವನ್ನು ಪೂರ್ಣಗೊಳಿಸಿದ್ದೀರಿ. NATTON SkillX Junior ಜೊತೆ ಕಲಿಯುತ್ತಿರಿ!`,
        coEn: 'See you in the next cartoon lesson—stay curious every day!',
        coKn: 'ಮುಂದಿನ ಕಾರ್ಟೂನ್ ಪಾಠದಲ್ಲಿ ಸಿಗೋಣ—ಪ್ರತಿ ದಿನ ಕುತೂಹಲದಿಂದ ಕಲಿಯಿರಿ!',
        keyword: 'CREATE',
        emotion: 'Celebratory',
        camera: 'Clean centered studio sign-off',
        action: 'High-five wave beside the NATTON SkillX Junior emblem',
      }
    );
  } else {
    baseSections.push(
      {
        sectionType: 'Hook',
        title: 'Curious Opening Hook',
        en: adaptSentenceForAge(knowledge.hookEn, params.ageGroup),
        kn: knowledge.hookKn,
        coEn: adaptSentenceForAge(knowledge.hookCoEn, params.ageGroup),
        coKn: knowledge.hookCoKn,
        keyword: 'DISCOVER',
        emotion: 'Excited & Curious',
        camera: 'Gentle push-in medium close-up',
        action: 'Waving cheerfully and pointing toward a floating cyan curiosity spark',
      },
      {
        sectionType: 'Introduction',
        title: `Introducing ${params.topic}`,
        en: adaptSentenceForAge(knowledge.introEn, params.ageGroup),
        kn: knowledge.introKn,
        coEn: adaptSentenceForAge(knowledge.introCoEn, params.ageGroup),
        coKn: knowledge.introCoKn,
        keyword: 'LEARN',
        emotion: 'Warm & Welcoming',
        camera: 'Balanced 3/4 classroom medium shot',
        action: 'Presenting an illuminated holographic topic board beside the character',
      }
    );

    const mainConceptsNeeded = Math.max(1, targetScenes - 5);
    for (let i = 0; i < mainConceptsNeeded; i++) {
      const concept = knowledge.concepts[i % knowledge.concepts.length];
      const partSuffix = mainConceptsNeeded > 2 ? ` (Part ${i + 1})` : '';
      baseSections.push({
        sectionType: 'Main Concept',
        title: `${concept.title}${partSuffix}`,
        en: adaptSentenceForAge(concept.en, params.ageGroup),
        kn: concept.kn,
        coEn: adaptSentenceForAge(concept.coEn, params.ageGroup),
        coKn: concept.coKn,
        keyword: concept.keyword,
        emotion: 'Focused & Encouraging',
        camera: i % 2 === 0 ? 'Slow lateral pan with visual diagram' : 'Steady waist-up studio framing',
        action: 'Explaining visual pattern blocks and glowing interactive diagrams',
      });
    }

    baseSections.push(
      {
        sectionType: 'Real-World Example',
        title: 'Real-World Everyday Connection',
        en: adaptSentenceForAge(knowledge.exampleEn, params.ageGroup),
        kn: knowledge.exampleKn,
        coEn: adaptSentenceForAge(knowledge.exampleCoEn, params.ageGroup),
        coKn: knowledge.exampleCoKn,
        keyword: 'REAL WORLD',
        emotion: 'Delighted Discovery',
        camera: 'Wide collaborative discovery view',
        action: 'Demonstrating a kid-friendly everyday example on a holographic tablet',
      },
      {
        sectionType: 'Interactive Question',
        title: 'Think & Share Pause',
        en: adaptSentenceForAge(knowledge.questionEn, params.ageGroup),
        kn: knowledge.questionKn,
        coEn: adaptSentenceForAge(knowledge.questionCoEn, params.ageGroup),
        coKn: knowledge.questionCoKn,
        keyword: 'YOUR TURN',
        emotion: 'Playful Questioning',
        camera: 'Direct eye-level engagement shot',
        action: 'Tilting head warmly with an orange question highlight icon',
      },
      {
        sectionType: 'Conclusion',
        title: 'Key Takeaway Recap',
        en: adaptSentenceForAge(knowledge.conclusionEn, params.ageGroup),
        kn: knowledge.conclusionKn,
        coEn: adaptSentenceForAge(knowledge.conclusionCoEn, params.ageGroup),
        coKn: knowledge.conclusionCoKn,
        keyword: 'INNOVATE',
        emotion: 'Proud & Inspiring',
        camera: 'Smooth pull-back classroom view',
        action: 'Summarizing the lesson milestones with cheerful gestures',
      },
      {
        sectionType: 'Call to Action',
        title: 'NATTON SkillX Junior Outro',
        en: 'Keep learning, keep exploring, and keep creating with NATTON SkillX Junior!',
        kn: 'ಕಲಿಯುತ್ತಿರಿ, ಅನ್ವೇಷಿಸುತ್ತಿರಿ, NATTON SkillX Junior ಜೊತೆ ಸೃಷ್ಟಿಸುತ್ತಿರಿ!',
        coEn: 'Ask us anything in the two-way chat below—see you in the next episode!',
        coKn: 'ಕೆಳಗಿನ ಸಂವಾದದಲ್ಲಿ ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ—ಮುಂದಿನ ಸಂಚಿಕೆಯಲ್ಲಿ ಸಿಗೋಣ!',
        keyword: 'CREATE',
        emotion: 'Celebratory',
        camera: 'Clean centered studio sign-off',
        action: 'High-five wave beside the NATTON SkillX Junior emblem',
      }
    );
  }

  const finalSections = baseSections.slice(0, Math.max(4, targetScenes));
  const avgSec = Math.max(3, Math.round(params.durationSec / finalSections.length));

  return finalSections.map((sec, idx) => {
    const env = NATTON_ENVIRONMENTS[idx % NATTON_ENVIRONMENTS.length];
    const isLast = idx === finalSections.length - 1;
    const allocatedSec = isLast
      ? Math.max(3, params.durationSec - avgSec * (finalSections.length - 1))
      : avgSec;

    const dialogueTurns: DialogueTurn[] = twoWay
      ? [
          {
            speaker: 'primary',
            textEn: sec.en,
            textKn: sec.kn,
            keyword: sec.keyword,
          },
          {
            speaker: 'secondary',
            textEn: sec.coEn,
            textKn: sec.coKn,
            keyword: sec.keyword,
          },
        ]
      : [
          {
            speaker: 'primary',
            textEn: sec.en,
            textKn: sec.kn,
            keyword: sec.keyword,
          },
        ];

    const combinedEn = twoWay ? `${sec.en} ${sec.coEn}` : sec.en;
    const combinedKn = twoWay ? `${sec.kn} ${sec.coKn}` : sec.kn;

    const structuredPrompt = {
      characterIdentity: twoWay
        ? `${character.name} (${character.characterCode}) + ${secondary.name} (${secondary.characterCode})`
        : `${character.name} (${character.characterCode}, ${character.roleType}, Seed ${character.seed})`,
      characterReference: character.referenceImage,
      characterClothing: `${character.clothing} (${character.clothingColors})`,
      environment: `${env.name} — NATTON Junior Future Learning World`,
      action: sec.action,
      emotion: sec.emotion,
      camera: sec.camera,
      lighting: `${env.lighting}, soft shadows, high-clarity 3D cartoon rim light`,
      composition: `${params.aspectRatio} safe-area framed for ${template?.title || 'Educational Lesson'}`,
      brandPalette: 'Primary Navy #071B4D, Bright Cyan #25B9E6, Turquoise #20C5D8, Orange #F47B32, Light #F5FAFD',
      animation: 'Two-way human voice lip-sync & expressive character conversation',
      durationSec: allocatedSec,
      aspectRatio: params.aspectRatio,
      negativePrompt: character.negativePrompt || GLOBAL_NEGATIVE_PROMPT,
    };

    const visualPrompt = [
      `[${structuredPrompt.characterIdentity}]`,
      `Wearing ${structuredPrompt.characterClothing}.`,
      `Action: ${structuredPrompt.action}. Emotion: ${structuredPrompt.emotion}.`,
      `Environment: ${structuredPrompt.environment}.`,
      `Camera: ${structuredPrompt.camera}. Lighting: ${structuredPrompt.lighting}.`,
      `Style: ${character.renderingStyle}, NATTON SkillX Junior Future Learning World.`,
    ].join(' ');

    return {
      id: `scene-${idx + 1}`,
      order: idx + 1,
      sectionType: sec.sectionType,
      title: sec.title,
      narrationEn: combinedEn,
      narrationKn: combinedKn,
      dialogueTurns,
      subtitleKeyword: sec.keyword,
      visualPrompt,
      structuredPrompt,
      environmentImage: env.image,
      characterImage: character.referenceImage,
      cameraStyle: sec.camera,
      emotion: sec.emotion,
      transitionType: idx === 0 ? 'Crossfade' : idx % 2 === 0 ? 'Slide Cyan' : 'Crossfade',
      sfxCue:
        sec.sectionType === 'Hook'
          ? 'Spark'
          : sec.sectionType === 'Interactive Question'
            ? 'Pop'
            : sec.sectionType === 'Call to Action'
              ? 'Celebration'
              : 'Chime',
      durationSec: allocatedSec,
      status: 'Queued',
    };
  });
}

export function generateInteractiveCharacterReply(params: {
  userMessage: string;
  topic: string;
  characterName: string;
  ageGroup: AgeGroup;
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
  if (/\b(why|how|what|explain|example|meaning)\b/i.test(lower)) {
    const knowledge = selectTopicKnowledge(`${q} ${cleanTopic}`);
    const core = adaptSentenceForAge(knowledge.concepts[0]?.en || knowledge.introEn, params.ageGroup);
    const coreKn = knowledge.concepts[0]?.kn || knowledge.introKn;
    return {
      replyEn: `Great question! Here is how it works: ${core} Would you like to try a fun real-world example next?`,
      replyKn: `ಅದ್ಭುತ ಪ್ರಶ್ನೆ! ${coreKn} ಮುಂದಿನ ಉದಾಹರಣೆಯನ್ನು ನೋಡೋಣವೇ?`,
      keyword: knowledge.concepts[0]?.keyword || 'DISCOVER',
    };
  }
  if (/\b(quiz|test|game|challenge|question)\b/i.test(lower)) {
    const knowledge = selectTopicKnowledge(cleanTopic);
    return {
      replyEn: `Let us play a quick brain challenge! ${adaptSentenceForAge(knowledge.questionEn, params.ageGroup)}`,
      replyKn: `ಬನ್ನಿ ಒಂದು ಚಿಕ್ಕ ರಸಪ್ರಶ್ನೆ ಆಡೋಣ! ${knowledge.questionKn}`,
      keyword: 'QUIZ',
    };
  }
  if (/\b(thank|thanks|awesome|cool|nice|good|super)\b/i.test(lower)) {
    return {
      replyEn: `You are so welcome! Your curiosity makes learning ${cleanTopic} super fun. What should we explore next?`,
      replyKn: `ನಿಮಗೆ ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ಕುತೂಹಲ ಕಲಿಕೆಯನ್ನು ಇನ್ನಷ್ಟು ಮೋಜಿನದಾಗಿ ಮಾಡುತ್ತದೆ. ಮುಂದೆ ಏನು ಕಲಿಯೋಣ?`,
      keyword: 'GREAT JOB',
    };
  }

  return {
    replyEn: `I love that thought about "${q.slice(0, 60)}"! In ${cleanTopic}, connecting your own ideas with step-by-step practice helps you become an inventor. Ask me "why" or "give an example" anytime!`,
    replyKn: `ನಿಮ್ಮ ಆಲೋಚನೆ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ${cleanTopic} ನಲ್ಲಿ ಹಂತ-ಹಂತವಾಗಿ ಅಭ್ಯಾಸ ಮಾಡಿದರೆ ನೀವೂ ಹೊಸದನ್ನು ಸೃಷ್ಟಿಸಬಹುದು!`,
    keyword: 'CURIOUS',
  };
}

export function buildOutputFileName(projectName: string, episodeNumber?: number): string {
  const safeName = (projectName || 'Educational_Video')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Lesson';
  const ep = episodeNumber ? `Episode_${String(episodeNumber).padStart(2, '0')}` : 'Episode_01';
  const dateStr = new Date().toISOString().slice(0, 10);
  return `NATTON_Junior_${safeName}_${ep}_${dateStr}.mp4`;
}
