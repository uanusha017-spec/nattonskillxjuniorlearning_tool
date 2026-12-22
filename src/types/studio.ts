export type AgeGroup = '4-6' | '7-9' | '10-12' | '13-15' | 'Beginner' | 'Intermediate';
export type VideoLanguage = 'English' | 'Kannada' | 'English + Kannada';
export type AspectRatio = '16:9' | '9:16' | '1:1';
export type VideoResolution = '720p' | '1080p' | '4K';
export type WatermarkPosition = 'Top-left' | 'Top-right' | 'Bottom-left' | 'Bottom-right';

export type CharacterRoleType =
  | 'Child Boy'
  | 'Child Girl'
  | 'Teacher'
  | 'Parent'
  | 'Friendly AI Robot'
  | 'Scientist'
  | 'Astronaut'
  | 'Coding Mentor'
  | 'Animal Character'
  | 'Fantasy Educational';

export type VoiceStyle =
  | 'Friendly Female Teacher'
  | 'Friendly Male Teacher'
  | 'Young Narrator'
  | 'Friendly Robot'
  | 'Storytelling Voice'
  | 'Energetic Presenter';

export type PipelineStatus =
  | 'Queued'
  | 'Preparing'
  | 'Generating Script'
  | 'Generating Images'
  | 'Generating Animation'
  | 'Generating Voice'
  | 'Generating Subtitles'
  | 'Rendering'
  | 'Finalizing'
  | 'Completed'
  | 'Failed'
  | 'Paused'
  | 'Archived';

export type SceneSectionType =
  | 'Hook'
  | 'Introduction'
  | 'Main Concept'
  | 'Real-World Example'
  | 'Interactive Question'
  | 'Conclusion'
  | 'Call to Action';

export type ProviderKind =
  | 'local_ffmpeg'
  | 'local_open_source'
  | 'self_hosted'
  | 'webgpu'
  | 'external_optional';

export type VisemeState = 'smile' | 'closed' | 'mid_e' | 'round_o' | 'wide_ah';

export interface VisemeEvent {
  startSec: number;
  endSec: number;
  viseme: VisemeState;
  word?: string;
}

export interface MouthAnchor {
  xRatio: number;
  yRatio: number;
  wRatio: number;
  hRatio: number;
  style: 'human' | 'robot';
  skinColor: string;
  lipColor: string;
}

export interface CharacterProfile {
  id: string;
  characterCode: string;
  name: string;
  roleType: CharacterRoleType;
  ageCategory: string;
  genderPresentation: string;
  faceReference: string;
  hairStyle: string;
  clothing: string;
  clothingColors: string;
  accessories: string;
  bodyProportions: string;
  renderingStyle: string;
  voiceStyle: VoiceStyle;
  personality: string;
  speakingStyle: string;
  description: string;
  referenceImage: string;
  mouthAnchor?: MouthAnchor;
  negativePrompt: string;
  seed: string;
  isLocked: boolean;
  isMascot: boolean;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StructuredScenePrompt {
  characterIdentity: string;
  characterReference: string;
  characterClothing: string;
  environment: string;
  action: string;
  emotion: string;
  camera: string;
  lighting: string;
  composition: string;
  brandPalette: string;
  animation: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  negativePrompt: string;
}

export interface DialogueTurn {
  speaker: 'primary' | 'secondary';
  textEn: string;
  textKn: string;
  keyword: string;
}

export interface SceneItem {
  id: string;
  order: number;
  sectionType: SceneSectionType;
  title: string;
  narrationEn: string;
  narrationKn: string;
  dialogueTurns?: DialogueTurn[];
  subtitleKeyword: string;
  visualPrompt: string;
  structuredPrompt: StructuredScenePrompt;
  environmentImage: string;
  characterImage: string;
  cameraStyle: string;
  emotion: string;
  transitionType: 'Crossfade' | 'Slide Cyan' | 'Zoom In' | 'Clean Cut';
  sfxCue: 'Chime' | 'Spark' | 'Pop' | 'Celebration' | 'None';
  durationSec: number;
  status: 'Queued' | 'Rendering' | 'Completed' | 'Failed';
}

export interface QualityCheckItem {
  check: string;
  passed: boolean;
  detail: string;
}

export interface QualityReport {
  overallPassed: boolean;
  checkedAt: string;
  checks: QualityCheckItem[];
}

export type HomeworkQuestionType = 'mcq' | 'fill_blank' | 'short_qa';

export interface HomeworkQuestionItem {
  id: string;
  type: HomeworkQuestionType;
  subTopic: string;
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
}

export interface StudyConceptNote {
  subTopic: string;
  keyPoint: string;
  definition?: string;
  teacherExplanation: string;
  realWorldExample: string;
  secondExample?: string;
}

export interface StudyVocabularyItem {
  term: string;
  meaning: string;
}

export interface ResearchSourceCitation {
  url: string;
  title?: string;
}

export interface ResearchedCheckItem {
  type: 'mcq' | 'fill_blank';
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
}

export interface ResearchedSubTopicLesson {
  subTopic: string;
  keyword: string;
  definitionEn?: string;
  definitionKn?: string;
  teacherExplanationEn: string;
  teacherExplanationKn: string;
  howItWorksEn?: string;
  howItWorksKn?: string;
  studentResponseEn: string;
  studentResponseKn: string;
  realWorldExampleEn: string;
  realWorldExampleKn: string;
  secondExampleEn?: string;
  secondExampleKn?: string;
  inVideoCheck?: ResearchedCheckItem;
}

export interface GroundedResearchPayload {
  mainTopic: string;
  subTopics: string[];
  topicDefinitionEn?: string;
  topicDefinitionKn?: string;
  introExamples?: string[];
  overviewExplanationEn: string;
  overviewExplanationKn: string;
  overviewStudentReactionEn: string;
  overviewStudentReactionKn: string;
  introWarmupChecks?: ResearchedCheckItem[];
  subTopicLessons: ResearchedSubTopicLesson[];
  applicationsEn?: string;
  applicationsKn?: string;
  memoryTipEn?: string;
  memoryTipKn?: string;
  lessonSummary: string;
  vocabulary: StudyVocabularyItem[];
  funFact: string;
  activity: string;
  homeAssignmentItems: HomeworkQuestionItem[];
  studyPracticeItems: HomeworkQuestionItem[];
  sources: ResearchSourceCitation[];
  researchedAt: string;
}

export interface HomeworkPack {
  id: string;
  projectId: string;
  projectName: string;
  mainTopic: string;
  subTopics: string[];
  previousProjectId?: string;
  previousTopic?: string;
  teacherName: string;
  studentName: string;
  ageGroup: AgeGroup;
  language: VideoLanguage;
  lessonSummary: string;
  topicDefinition?: string;
  topicIntroExamples?: string[];
  studyApplications?: string;
  studyMemoryTip?: string;
  items: HomeworkQuestionItem[];
  studyConceptNotes?: StudyConceptNote[];
  studyVocabulary?: StudyVocabularyItem[];
  studyFunFact?: string;
  studyActivity?: string;
  studyPracticeItems?: HomeworkQuestionItem[];
  researchSources?: ResearchSourceCitation[];
  completedForNextDay: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VideoProject {
  id: string;
  name: string;
  topic: string;
  subTopics?: string[];
  previousProjectId?: string;
  previousTopic?: string;
  lessonSummary?: string;
  homeworkId?: string;
  researchSources?: ResearchSourceCitation[];
  ageGroup: AgeGroup;
  language: VideoLanguage;
  durationSec: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  fps: number;
  characterId: string;
  secondaryCharacterId?: string;
  twoWayDialogueEnabled?: boolean;
  voiceStyle: VoiceStyle;
  templateId: string;
  status: PipelineStatus;
  courseId?: string;
  seriesName?: string;
  episodeNumber?: number;
  watermarkEnabled: boolean;
  watermarkPosition: WatermarkPosition;
  introEnabled: boolean;
  outroEnabled: boolean;
  musicTrackId: string;
  selectedThumbnailIndex: number;
  outputFileName: string;
  renderJobId?: string;
  scenes: SceneItem[];
  qualityReport?: QualityReport;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CourseSeries {
  id: string;
  title: string;
  mode: 'course' | 'series';
  ageGroup: AgeGroup;
  language: VideoLanguage;
  characterId: string;
  narratorVoice: VoiceStyle;
  lessonTitles: string[];
  projectIds: string[];
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface VideoTemplate {
  id: string;
  title: string;
  category: string;
  defaultDurationSec: number;
  defaultAspectRatio: AspectRatio;
  recommendedCharacterId: string;
  sampleTopic: string;
  description: string;
}

export interface BrandSettings {
  organizationName: string;
  tagline: string;
  website: string;
  socialHandle: string;
  contactInfo: string;
  defaultWatermark: boolean;
  defaultWatermarkPosition: WatermarkPosition;
}

export interface VideoProviderConfig {
  id: string;
  providerKey: string;
  name: string;
  kind: ProviderKind;
  enabled: boolean;
  endpointUrl: string;
  hardwareTarget: string;
  statusLabel: string;
  notes: string;
}

export interface RenderJobState {
  jobId: string;
  projectId: string;
  projectName: string;
  status: PipelineStatus;
  progress: number;
  currentStepLabel: string;
  totalScenes: number;
  completedScenes: number;
  failedSceneIndex?: number;
  errorMessage?: string;
  outputFileName: string;
  mp4Url?: string;
  fileSizeBytes?: number;
  providerId: string;
  qualityReport?: QualityReport;
  thumbnails: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HardwareCapabilities {
  ffmpegAvailable: boolean;
  ffmpegVersion: string;
  ffprobeAvailable: boolean;
  gpuDetected: boolean;
  gpuName: string;
  cpuCount: number;
  totalMemoryMb: number;
  freeMemoryMb: number;
  activeEngineMode: string;
  notice: string;
}
