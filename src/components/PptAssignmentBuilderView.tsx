import { useMemo, useState } from 'react';
import {
  BookCheck,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Film,
  Globe,
  Layers,
  Loader2,
  Play,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import {
  downloadHomeworkDocx,
  downloadHomeworkPdf,
  downloadStudyDeckPdf,
  downloadStudyDeckPptx,
} from '../lib/homeworkExporter.ts';
import { ensureStudyDeckFields, parseSubTopicsInput } from '../lib/promptEngine.ts';
import type {
  AgeGroup,
  AspectRatio,
  CharacterProfile,
  HomeworkPack,
  VideoLanguage,
} from '../types/studio.ts';

interface PptAssignmentBuilderViewProps {
  homeworkPacks: HomeworkPack[];
  activePackId: string;
  onSelectPackId: (id: string) => void;
  characters: CharacterProfile[];
  isGeneratingPpt: boolean;
  isGeneratingVideo: boolean;
  onBuildPptPack: (params: {
    mainTopic: string;
    subTopics: string[];
    ageGroup: AgeGroup;
    language: VideoLanguage;
    referenceUrls: string[];
  }) => Promise<HomeworkPack | null>;
  onGenerateContinuousVideo: (params: {
    pack: HomeworkPack;
    durationSec: number;
    aspectRatio: AspectRatio;
    teacherId: string;
    studentId: string;
    autoMatchMascots: boolean;
    startRender: boolean;
  }) => Promise<void>;
}

type PreviewTab = 'slides' | 'practice' | 'assignment';

const QUICK_TOPIC_PRESETS: Array<{ topic: string; subTopics: string }> = [
  {
    topic: 'Photosynthesis & Plant Food',
    subTopics: 'Sunlight & Chlorophyll, Water & Carbon Dioxide, Glucose & Oxygen Release',
  },
  {
    topic: 'The Solar System',
    subTopics: 'The Sun & Gravity, Rocky Inner Planets, Outer Gas Giants & Orbits',
  },
  {
    topic: 'Understanding Fractions',
    subTopics: 'Equal Parts of a Whole, Numerator & Denominator, Equivalent Fractions',
  },
  {
    topic: 'What is Artificial Intelligence?',
    subTopics: 'Training Data & Examples, Pattern Recognition, Safe & Helpful AI Habits',
  },
];

export function PptAssignmentBuilderView({
  homeworkPacks,
  activePackId,
  onSelectPackId,
  characters,
  isGeneratingPpt,
  isGeneratingVideo,
  onBuildPptPack,
  onGenerateContinuousVideo,
}: PptAssignmentBuilderViewProps) {
  const [mainTopic, setMainTopic] = useState('Photosynthesis & Plant Food');
  const [subTopicsText, setSubTopicsText] = useState(
    'Sunlight & Chlorophyll, Water & Carbon Dioxide, Glucose & Oxygen Release'
  );
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('7-9');
  const [language, setLanguage] = useState<VideoLanguage>('English');
  const [referenceUrlsText, setReferenceUrlsText] = useState('');

  const [previewTab, setPreviewTab] = useState<PreviewTab>('slides');
  const [includeAnswersInPpt, setIncludeAnswersInPpt] = useState(true);
  const [showPracticeAnswers, setShowPracticeAnswers] = useState(true);
  const [showAssignmentAnswers, setShowAssignmentAnswers] = useState(false);
  const [busyAction, setBusyAction] = useState<string>('');
  const [localError, setLocalError] = useState<string>('');

  // Continuous Video settings for the exact generated PPT
  const [autoMatchMascots, setAutoMatchMascots] = useState(true);
  const [teacherId, setTeacherId] = useState(characters[0]?.id || 'char-chiku-mascot');
  const [studentId, setStudentId] = useState(characters[1]?.id || 'char-anaya-girl');
  const [videoDurationSec, setVideoDurationSec] = useState<number>(180);
  const [videoAspectRatio, setVideoAspectRatio] = useState<AspectRatio>('16:9');
  const [startRenderNow, setStartRenderNow] = useState(true);

  const selectedPack = useMemo(() => {
    const raw = homeworkPacks.find((h) => h.id === activePackId) || homeworkPacks[0] || null;
    return raw ? ensureStudyDeckFields(raw) : null;
  }, [homeworkPacks, activePackId]);

  const practiceMcqs = useMemo(
    () => (selectedPack?.studyPracticeItems || []).filter((i) => i.type === 'mcq'),
    [selectedPack]
  );
  const practiceBlanks = useMemo(
    () => (selectedPack?.studyPracticeItems || []).filter((i) => i.type === 'fill_blank'),
    [selectedPack]
  );

  const handleSubmitBuilder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const cleanTopic = mainTopic.trim();
    if (!cleanTopic) {
      setLocalError('Please enter a Main Topic to build the PPT and Assignment.');
      return;
    }
    const subTopics = parseSubTopicsInput(subTopicsText);
    const urls = referenceUrlsText
      .split(/[\n,\s]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, 6);

    const created = await onBuildPptPack({
      mainTopic: cleanTopic,
      subTopics,
      ageGroup,
      language,
      referenceUrls: urls,
    });
    if (created) {
      onSelectPackId(created.id);
      setPreviewTab('slides');
    }
  };

  const handleDownloadPpt = async () => {
    if (!selectedPack) return;
    setBusyAction('pptx');
    setLocalError('');
    try {
      await downloadStudyDeckPptx(selectedPack, includeAnswersInPpt);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to export PPTX file.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadStudyPdf = () => {
    if (!selectedPack) return;
    setBusyAction('study_pdf');
    try {
      downloadStudyDeckPdf(selectedPack, includeAnswersInPpt);
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadQuestionsOnly = async (fmt: 'docx' | 'pdf') => {
    if (!selectedPack) return;
    setBusyAction(`q_only_${fmt}`);
    try {
      if (fmt === 'docx') {
        await downloadHomeworkDocx(selectedPack, false);
      } else {
        downloadHomeworkPdf(selectedPack, false);
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadQuestionsAndAnswers = async (fmt: 'docx' | 'pdf') => {
    if (!selectedPack) return;
    setBusyAction(`qa_${fmt}`);
    try {
      if (fmt === 'docx') {
        await downloadHomeworkDocx(selectedPack, true);
      } else {
        downloadHomeworkPdf(selectedPack, true);
      }
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Purpose */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1 max-w-3xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#071B4D] tracking-tight">
            AI PPT &amp; Assignment Builder
          </h1>
          <p className="text-sm text-slate-600">
            Generate a complete topic presentation with clear definitions, multiple everyday examples, quizzes, and fill-in-the-blanks, download Questions-Only and Questions+Answers separately, and convert the exact presentation into a continuous classroom video.
          </p>
        </div>
        {homeworkPacks.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span>Saved Packs: {homeworkPacks.length}</span>
          </div>
        )}
      </div>

      {localError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs font-medium text-red-700">
          {localError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone: Topic & Sub-Topic AI PPT Builder Form */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleSubmitBuilder}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-[#071B4D]">
                01. Topic &amp; Sub-Topics
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Every sub-topic gets its Definition, Explanation, Example 1, Example 2, Quizzes, Fill-in-the-Blanks, and a 20–40 Question Assignment.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#071B4D]">
                Quick Chapter Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset.topic}
                    type="button"
                    onClick={() => {
                      setMainTopic(preset.topic);
                      setSubTopicsText(preset.subTopics);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                      mainTopic === preset.topic
                        ? 'bg-[#071B4D] text-white border-[#071B4D]'
                        : 'bg-[#F5FAFD] text-[#071B4D] border-slate-200 hover:border-[#25B9E6]'
                    }`}
                  >
                    {preset.topic}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="ppt-main-topic"
                className="block text-xs font-semibold text-[#071B4D] mb-1"
              >
                Main Topic
              </label>
              <input
                id="ppt-main-topic"
                required
                value={mainTopic}
                onChange={(e) => setMainTopic(e.target.value)}
                placeholder="e.g. Photosynthesis & Plant Food"
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
              />
            </div>

            <div>
              <label
                htmlFor="ppt-subtopics"
                className="block text-xs font-semibold text-[#071B4D] mb-1"
              >
                Sub-Topics (comma or line separated)
              </label>
              <textarea
                id="ppt-subtopics"
                rows={3}
                value={subTopicsText}
                onChange={(e) => setSubTopicsText(e.target.value)}
                placeholder="Sunlight & Chlorophyll, Water & Carbon Dioxide, Glucose & Oxygen Release"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ppt-age-group"
                  className="block text-xs font-semibold text-[#071B4D] mb-1"
                >
                  Student Level
                </label>
                <select
                  id="ppt-age-group"
                  value={ageGroup}
                  onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="4-6">Age 4–6</option>
                  <option value="7-9">Age 7–9</option>
                  <option value="10-12">Age 10–12</option>
                  <option value="13-15">Age 13–15</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="ppt-language"
                  className="block text-xs font-semibold text-[#071B4D] mb-1"
                >
                  Language
                </label>
                <select
                  id="ppt-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as VideoLanguage)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="English">English</option>
                  <option value="Kannada">Kannada</option>
                  <option value="English + Kannada">English + Kannada</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="ppt-urls"
                className="block text-xs font-semibold text-[#071B4D] mb-1"
              >
                Optional Google / YouTube / Web URLs
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  id="ppt-urls"
                  type="text"
                  value={referenceUrlsText}
                  onChange={(e) => setReferenceUrlsText(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isGeneratingPpt}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-sm font-bold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] disabled:opacity-60 transition-colors"
            >
              {isGeneratingPpt ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#25B9E6]" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#25B9E6]" />
              )}
              {isGeneratingPpt ? 'Researching & Building PPT...' : 'Generate AI PPT & Assignment'}
            </button>
          </form>

          {/* Saved PPT & Assignment Library Switcher */}
          {homeworkPacks.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#071B4D]">
                  Recent Generated Decks
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {homeworkPacks.length} total
                </span>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {homeworkPacks.map((hw) => {
                  const active = selectedPack?.id === hw.id;
                  return (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => onSelectPackId(hw.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                        active
                          ? 'border-[#25B9E6] bg-[#F5FAFD] text-[#071B4D]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold truncate">{hw.mainTopic}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                        {hw.subTopics.length} sub-topics · {hw.items.length} assignment Qs · Age {hw.ageGroup}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Zone: Generated PPT Preview + Separate Document Downloads + Continuous PPT-to-Video */}
        <div className="lg:col-span-8 space-y-6">
          {!selectedPack ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Presentation className="w-10 h-10 text-[#25B9E6] mx-auto" />
              <h2 className="font-display text-lg font-bold text-[#071B4D]">
                Ready to Build Your Topic Presentation &amp; Assignments
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Enter your Main Topic and Sub-Topics on the left and click Generate AI PPT &amp; Assignment to inspect slides, export documents separately, and turn the deck into a continuous video.
              </p>
            </div>
          ) : (
            <>
              {/* Separate Document Downloads Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                      <span>Created by: nattonskillxjunior</span>
                      <span aria-hidden="true">·</span>
                      <span>{(selectedPack.studyConceptNotes || []).length} sub-topics</span>
                      <span aria-hidden="true">·</span>
                      <span>{practiceMcqs.length} quizzes</span>
                      <span aria-hidden="true">·</span>
                      <span>{practiceBlanks.length} fill-in-the-blanks</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedPack.items.length} assignment Qs</span>
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#071B4D]">
                      {selectedPack.mainTopic}
                    </h2>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#071B4D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeAnswersInPpt}
                      onChange={(e) => setIncludeAnswersInPpt(e.target.checked)}
                      className="accent-[#071B4D]"
                    />
                    Include Answer Key inside PPTX
                  </label>
                </div>

                {/* 3 Separate Export Columns */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Export 1: Branded PPTX + Study PDF */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-[#F5FAFD] space-y-3 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="text-xs font-bold text-[#071B4D]">
                        1. Presentation Deck
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Logo + Title + Created by: nattonskillxjunior, all definitions, multiple examples, quizzes &amp; fill-in-the-blanks.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'pptx'}
                        onClick={() => void handleDownloadPpt()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8] whitespace-nowrap shrink-0"
                      >
                        <Presentation className="w-3.5 h-3.5" />
                        {busyAction === 'pptx' ? 'Exporting...' : 'Download PPT (.pptx)'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadStudyPdf}
                        className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-[#071B4D] hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0284C7]" />
                        Deck PDF
                      </button>
                    </div>
                  </div>

                  {/* Export 2: Assignment Questions ONLY */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white space-y-3 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="text-xs font-bold text-[#071B4D]">
                        2. Assignment Questions Only
                      </h3>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        Student worksheet with {selectedPack.items.length} questions and blank lines—answers excluded.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'q_only_docx'}
                        onClick={() => void handleDownloadQuestionsOnly('docx')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] whitespace-nowrap shrink-0"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#25B9E6]" />
                        Word (.docx)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadQuestionsOnly('pdf')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg border border-[#071B4D] text-[#071B4D] bg-white hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </div>
                  </div>

                  {/* Export 3: Assignment Questions + Answers */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white space-y-3 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="text-xs font-bold text-[#065F46]">
                        3. Questions + Answers Key
                      </h3>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        Complete teacher copy with all {selectedPack.items.length} questions, solutions, and explanations.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'qa_docx'}
                        onClick={() => void handleDownloadQuestionsAndAnswers('docx')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Word (.docx)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadQuestionsAndAnswers('pdf')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Continuous Video Generator Directly From This Exact PPT */}
              <div className="bg-[#071B4D] text-white border border-[#0B245C] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#25B9E6]">
                      <Film className="w-4 h-4" />
                      <span>Continuous Classroom Video from Exact PPT Content</span>
                    </div>
                    <h3 className="font-display text-lg font-bold">
                      Convert This Presentation into a Continuous Teaching Video
                    </h3>
                    <p className="text-xs text-slate-300">
                      Builds one continuous Teacher &amp; Student class from these exact definitions and concepts—never reading slide-by-slide—enriched with topic intro examples, 3 everyday examples per sub-topic, and interactive Quizzes &amp; Fill-in-the-Blanks.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isGeneratingVideo}
                    onClick={() =>
                      void onGenerateContinuousVideo({
                        pack: selectedPack,
                        durationSec: videoDurationSec,
                        aspectRatio: videoAspectRatio,
                        teacherId,
                        studentId,
                        autoMatchMascots,
                        startRender: startRenderNow,
                      })
                    }
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-bold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    {isGeneratingVideo ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    {isGeneratingVideo ? 'Generating Video...' : 'Generate Continuous Video from PPT'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Teacher &amp; Student Pair
                    </label>
                    <label className="flex items-center gap-2 text-xs text-white cursor-pointer py-1.5">
                      <input
                        type="checkbox"
                        checked={autoMatchMascots}
                        onChange={(e) => setAutoMatchMascots(e.target.checked)}
                        className="accent-[#25B9E6]"
                      />
                      Auto-Match from Topic
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Teacher Character
                    </label>
                    <select
                      disabled={autoMatchMascots}
                      value={teacherId}
                      onChange={(e) => setTeacherId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg bg-[#0B245C] border border-white/20 text-white disabled:opacity-60"
                    >
                      {characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Target Duration &amp; Format
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={videoDurationSec}
                        onChange={(e) => setVideoDurationSec(Number(e.target.value))}
                        className="flex-1 px-2 py-2 text-xs rounded-lg bg-[#0B245C] border border-white/20 text-white"
                      >
                        <option value={90}>90 sec</option>
                        <option value={120}>2 min</option>
                        <option value={180}>3 min</option>
                        <option value={300}>5 min</option>
                      </select>
                      <select
                        value={videoAspectRatio}
                        onChange={(e) => setVideoAspectRatio(e.target.value as AspectRatio)}
                        className="px-2 py-2 text-xs rounded-lg bg-[#0B245C] border border-white/20 text-white"
                      >
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Render Action
                    </label>
                    <select
                      value={startRenderNow ? 'render' : 'script'}
                      onChange={(e) => setStartRenderNow(e.target.value === 'render')}
                      className="w-full px-2.5 py-2 text-xs rounded-lg bg-[#0B245C] border border-white/20 text-white"
                    >
                      <option value="render">Render MP4 Immediately</option>
                      <option value="script">Review Continuous Script First</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Interactive Deck Content Inspection Zone */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 bg-[#F5FAFD] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('slides')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        previewTab === 'slides'
                          ? 'bg-white text-[#071B4D] shadow-sm'
                          : 'text-slate-600 hover:text-[#071B4D]'
                      }`}
                    >
                      01. Definitions &amp; Examples ({(selectedPack.studyConceptNotes || []).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('practice')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        previewTab === 'practice'
                          ? 'bg-white text-[#071B4D] shadow-sm'
                          : 'text-slate-600 hover:text-[#071B4D]'
                      }`}
                    >
                      02. Quizzes &amp; Fill-Blanks ({practiceMcqs.length + practiceBlanks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('assignment')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        previewTab === 'assignment'
                          ? 'bg-white text-[#071B4D] shadow-sm'
                          : 'text-slate-600 hover:text-[#071B4D]'
                      }`}
                    >
                      03. Assignment Bank ({selectedPack.items.length})
                    </button>
                  </div>

                  {previewTab === 'practice' && (
                    <button
                      type="button"
                      onClick={() => setShowPracticeAnswers((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-[#071B4D] hover:bg-slate-50"
                    >
                      {showPracticeAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showPracticeAnswers ? 'Hide Answers' : 'Show Answers'}
                    </button>
                  )}

                  {previewTab === 'assignment' && (
                    <button
                      type="button"
                      onClick={() => setShowAssignmentAnswers((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-[#071B4D] hover:bg-slate-50"
                    >
                      {showAssignmentAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showAssignmentAnswers ? 'Hide Answers' : 'Show Answer Key'}
                    </button>
                  )}
                </div>

                {/* Tab 1: Definitions & Examples */}
                {previewTab === 'slides' && (
                  <div className="p-5 space-y-6">
                    {/* Cover Branding Preview + Topic Intro Definition & Examples */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch border-b border-slate-200 pb-6">
                      <div className="md:col-span-5 bg-[#071B4D] text-white rounded-lg p-5 flex flex-col justify-between space-y-4">
                        <div className="bg-white rounded-md p-2.5 w-fit">
                          <img
                            src={NATTON_BRAND_LOGO_URL}
                            alt="NATTON SkillX Junior Logo"
                            referrerPolicy="no-referrer"
                            className="h-9 w-auto object-contain"
                          />
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs text-[#25B9E6] font-semibold">
                            PPT Cover Slide Preview
                          </p>
                          <h3 className="font-display text-lg font-bold leading-snug">
                            {selectedPack.mainTopic}
                          </h3>
                        </div>
                        <p className="text-xs font-bold text-amber-300">
                          Created by: nattonskillxjunior
                        </p>
                      </div>

                      <div className="md:col-span-7 bg-[#F5FAFD] border border-slate-200 rounded-lg p-5 space-y-3">
                        <h4 className="font-display text-sm font-bold text-[#071B4D]">
                          Topic Introduction: Definition &amp; Early Examples
                        </h4>
                        <p className="text-xs text-slate-800 leading-relaxed">
                          <span className="font-bold text-[#071B4D]">Definition: </span>
                          {selectedPack.topicDefinition}
                        </p>
                        {(selectedPack.topicIntroExamples || []).length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
                            {(selectedPack.topicIntroExamples || []).map((ex, i) => (
                              <p key={i} className="text-xs text-emerald-900 leading-relaxed">
                                <span className="font-bold">Intro Example {i + 1}: </span>
                                {ex}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Sub-Topic Modules with Definition + Multiple Examples */}
                    <div className="space-y-5">
                      {(selectedPack.studyConceptNotes || []).map((note, idx) => (
                        <div
                          key={`${note.subTopic}_${idx}`}
                          className="border border-slate-200 rounded-lg p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <h4 className="font-display text-base font-bold text-[#071B4D]">
                              {idx + 1}. {note.subTopic}
                            </h4>
                            <span className="text-xs font-medium text-slate-500">
                              Key Focus: {note.keyPoint}
                            </span>
                          </div>

                          <p className="text-xs text-[#071B4D] bg-sky-50 border border-sky-200 rounded-md p-3 leading-relaxed">
                            <span className="font-bold">Definition: </span>
                            {note.definition}
                          </p>

                          <p className="text-xs text-slate-700 leading-relaxed">
                            <span className="font-semibold text-[#071B4D]">Explanation: </span>
                            {note.teacherExplanation}
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div className="bg-emerald-50/70 border border-emerald-200 rounded-md p-3 text-xs text-emerald-950 leading-relaxed">
                              <span className="block font-bold text-emerald-800 mb-1">
                                Example 1
                              </span>
                              {note.realWorldExample}
                            </div>
                            <div className="bg-orange-50/70 border border-orange-200 rounded-md p-3 text-xs text-orange-950 leading-relaxed">
                              <span className="block font-bold text-orange-800 mb-1">
                                Example 2
                              </span>
                              {note.secondExample || note.realWorldExample}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Key Vocabulary & Applications */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                      <div className="space-y-2">
                        <h4 className="font-display text-sm font-bold text-[#071B4D]">
                          Key Terms &amp; Definitions
                        </h4>
                        <ul className="space-y-1.5">
                          {(selectedPack.studyVocabulary || []).map((v) => (
                            <li key={v.term} className="text-xs text-slate-700">
                              <span className="font-bold text-[#071B4D]">{v.term}: </span>
                              {v.meaning}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-2 text-xs text-slate-700">
                        <h4 className="font-display text-sm font-bold text-[#071B4D]">
                          Memory Tip &amp; Discovery Fact
                        </h4>
                        {selectedPack.studyMemoryTip && (
                          <p className="text-[#071B4D] font-medium">{selectedPack.studyMemoryTip}</p>
                        )}
                        {selectedPack.studyFunFact && <p>{selectedPack.studyFunFact}</p>}
                        {selectedPack.studyActivity && (
                          <p className="text-slate-600">{selectedPack.studyActivity}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Quizzes & Fill-in-the-Blanks */}
                {previewTab === 'practice' && (
                  <div className="p-5 space-y-6">
                    <div className="space-y-3">
                      <h4 className="font-display text-sm font-bold text-[#071B4D] flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#25B9E6]" />
                        PPT &amp; Continuous Video Quiz Questions ({practiceMcqs.length})
                      </h4>
                      <div className="space-y-3">
                        {practiceMcqs.map((q, idx) => (
                          <div
                            key={q.id}
                            className="border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs"
                          >
                            <p className="font-bold text-[#071B4D]">
                              Q{idx + 1}. [{q.subTopic}] {q.question}
                            </p>
                            {q.options && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-700">
                                {q.options.map((opt, oi) => (
                                  <div key={oi} className="px-2.5 py-1.5 rounded bg-[#F5FAFD] border border-slate-200">
                                    ({String.fromCharCode(65 + oi)}) {opt}
                                  </div>
                                ))}
                              </div>
                            )}
                            {showPracticeAnswers && (
                              <p className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 font-semibold">
                                Answer: {q.answer} — <span className="font-normal">{q.explanation}</span>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-slate-200 pt-5">
                      <h4 className="font-display text-sm font-bold text-[#071B4D] flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#F47B32]" />
                        PPT &amp; Continuous Video Fill-in-the-Blanks ({practiceBlanks.length})
                      </h4>
                      <div className="space-y-2.5">
                        {practiceBlanks.map((b, idx) => (
                          <div
                            key={b.id}
                            className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs"
                          >
                            <p className="font-semibold text-[#071B4D]">
                              {idx + 1}. [{b.subTopic}] {b.question}
                            </p>
                            {showPracticeAnswers && (
                              <p className="text-emerald-800 font-semibold">
                                Answer: {b.answer} ({b.explanation})
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 3: Separate Assignment Bank */}
                {previewTab === 'assignment' && (
                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        <BookCheck className="w-4 h-4 text-[#25B9E6]" />
                        All {selectedPack.items.length} assignment questions are stored automatically in Admin Panel and downloadable separately as Questions-Only vs Questions+Answers.
                      </p>
                    </div>
                    <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                      {selectedPack.items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Question {idx + 1} · {item.subTopic}
                            </span>
                            <span>
                              {item.type === 'mcq'
                                ? 'Multiple Choice'
                                : item.type === 'fill_blank'
                                  ? 'Fill in the Blank'
                                  : 'Short Answer'}
                            </span>
                          </div>
                          <p className="font-bold text-[#071B4D]">{item.question}</p>
                          {item.options && (
                            <p className="text-slate-600">
                              {item.options
                                .map((o, oi) => `(${String.fromCharCode(65 + oi)}) ${o}`)
                                .join(' · ')}
                            </p>
                          )}
                          {showAssignmentAnswers && (
                            <p className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 font-semibold">
                              Answer: {item.answer} — <span className="font-normal">{item.explanation}</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
