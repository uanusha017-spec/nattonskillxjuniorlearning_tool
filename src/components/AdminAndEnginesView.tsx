import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Pause,
  Play,
  Presentation,
  RotateCw,
  Search,
  Server,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import { FUTURE_INDIC_LANGUAGES, MUSIC_LIBRARY, VOICE_LIBRARY } from '../data/studioDefaults.ts';
import { downloadVideoMp4 } from '../lib/downloadVideo.ts';
import {
  downloadHomeworkDocx,
  downloadHomeworkPdf,
  downloadStudyDeckPdf,
  downloadStudyDeckPptx,
} from '../lib/homeworkExporter.ts';
import type {
  BrandSettings,
  HardwareCapabilities,
  HomeworkPack,
  RenderJobState,
  VideoProviderConfig,
  WatermarkPosition,
} from '../types/studio.ts';

interface Props {
  activeSection: 'queue' | 'media' | 'admin';
  jobs: RenderJobState[];
  capabilities: HardwareCapabilities | null;
  providers: VideoProviderConfig[];
  brandSettings: BrandSettings;
  homeworkPacks: HomeworkPack[];
  adminAuthenticated: boolean;
  adminUsername: string | null;
  onAdminLogin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onAdminGoogleUnlock?: () => Promise<{ ok: boolean; error?: string }>;
  onAdminLogout: () => Promise<void>;
  isAdminUser: boolean;
  userEmail: string | null;
  onControlJob: (jobId: string, action: 'pause' | 'resume' | 'cancel' | 'retry') => void;
  onToggleProvider: (providerKey: string) => void;
  onUpdateProviderEndpoint: (providerKey: string, endpointUrl: string) => void;
  onSaveBrandSettings: (next: BrandSettings) => void;
  onToggleHomeworkCompleted: (homeworkId: string) => void;
  onDeleteHomework: (homeworkId: string) => void;
  onWatchJobProject?: (projectId: string) => void;
}

export const AdminAndEnginesView: React.FC<Props> = ({
  activeSection,
  jobs,
  capabilities,
  providers,
  brandSettings,
  homeworkPacks,
  adminAuthenticated,
  adminUsername,
  onAdminLogin,
  onAdminGoogleUnlock,
  onAdminLogout,
  isAdminUser,
  userEmail,
  onControlJob,
  onToggleProvider,
  onUpdateProviderEndpoint,
  onSaveBrandSettings,
  onToggleHomeworkCompleted,
  onDeleteHomework,
  onWatchJobProject,
}) => {
  const [draftBrand, setDraftBrand] = useState<BrandSettings>(brandSettings);
  const [savedNotice, setSavedNotice] = useState('');
  const [hwSearch, setHwSearch] = useState('');
  const [showAnswersInPreview, setShowAnswersInPreview] = useState(true);
  const [includeAnswersInExport, setIncludeAnswersInExport] = useState(true);
  const [expandedHwIds, setExpandedHwIds] = useState<Record<string, boolean>>({});
  const [previewModeByHw, setPreviewModeByHw] = useState<Record<string, 'homework' | 'study'>>({});

  // Admin Login Form State
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [queueError, setQueueError] = useState('');

  useEffect(() => {
    setDraftBrand(brandSettings);
  }, [brandSettings]);

  const filteredHomework = useMemo(() => {
    const q = hwSearch.trim().toLowerCase();
    if (!q) return homeworkPacks;
    return homeworkPacks.filter(
      (hw) =>
        hw.mainTopic.toLowerCase().includes(q) ||
        hw.projectName.toLowerCase().includes(q) ||
        hw.subTopics.some((s) => s.toLowerCase().includes(q)) ||
        hw.items.some((item) => item.question.toLowerCase().includes(q))
    );
  }, [homeworkPacks, hwSearch]);

  if (activeSection === 'media') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Voice Library, Music & Brand Kit
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Child-friendly English, Kannada, and bilingual narrators alongside NATTON Future Learning World music stems.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#071B4D]">
              Educational Narrator Voices
            </h3>
            <div className="divide-y divide-slate-100">
              {VOICE_LIBRARY.map((v) => (
                <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#071B4D]">{v.name}</p>
                    <p className="text-xs text-slate-500">{v.tone}</p>
                  </div>
                  <span className="text-xs text-[#20C5D8] font-medium shrink-0">
                    EN · KN · Bilingual
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-[#071B4D]">
                Future-Ready Regional Language Architecture
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {FUTURE_INDIC_LANGUAGES.join(' · ')}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#071B4D]">
              Royalty-Free Educational Music Stems
            </h3>
            <div className="divide-y divide-slate-100">
              {MUSIC_LIBRARY.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#071B4D]">{m.name}</p>
                    <p className="text-xs text-slate-500">{m.mood}</p>
                  </div>
                  <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                    {m.bpm} BPM
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeSection === 'queue') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#071B4D]">
              Render Queue & Local Inference Hardware
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Unlimited project generation — subject to available processing resources.
            </p>
          </div>
        </div>

        {/* Real Hardware & Capacity Telemetry */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <Cpu className="w-5 h-5 text-[#25B9E6] mt-0.5 shrink-0" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#071B4D]">
                  {capabilities?.activeEngineMode || 'Checking rendering hardware...'}
                </h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {capabilities ? `${capabilities.cpuCount} CPU cores · ${capabilities.freeMemoryMb}/${capabilities.totalMemoryMb} MB RAM` : ''}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {capabilities?.notice || 'Detecting local FFmpeg and GPU availability.'}
              </p>
              {capabilities && !capabilities.ffmpegAvailable && (
                <p className="text-xs font-semibold text-red-600 mt-2">
                  Video generation requires an available local or configured inference engine.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Queue List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F5FAFD] flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#071B4D]">
              Active & Recent Video Renders ({jobs.length})
            </h3>
          </div>

          {queueError && (
            <div className="mx-5 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{queueError}</span>
            </div>
          )}

          {jobs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No render jobs queued yet. Click Create My Video or Generate Video to render an MP4.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <div key={job.jobId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-display font-bold text-sm text-[#071B4D]">
                        {job.projectName}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {job.status} · {job.completedScenes}/{job.totalScenes} scenes · {job.outputFileName}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {job.status !== 'Completed' && job.status !== 'Failed' && job.status !== 'Paused' && (
                        <button
                          type="button"
                          onClick={() => onControlJob(job.jobId, 'pause')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </button>
                      )}
                      {job.status === 'Paused' && (
                        <button
                          type="button"
                          onClick={() => onControlJob(job.jobId, 'resume')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Resume
                        </button>
                      )}
                      {job.status !== 'Completed' && job.status !== 'Failed' && (
                        <button
                          type="button"
                          onClick={() => onControlJob(job.jobId, 'cancel')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                      {job.status === 'Failed' && (
                        <button
                          type="button"
                          onClick={() => onControlJob(job.jobId, 'retry')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-[#071B4D] text-white rounded-lg hover:bg-[#0B245C]"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          Retry
                        </button>
                      )}
                      {onWatchJobProject && (
                        <button
                          type="button"
                          onClick={() => onWatchJobProject(job.projectId)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#071B4D] text-white rounded-lg hover:bg-[#0B245C]"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Watch
                        </button>
                      )}
                      {job.status === 'Completed' && job.mp4Url ? (
                        <button
                          type="button"
                          disabled={downloadingJobId === job.jobId}
                          onClick={() => {
                            setQueueError('');
                            setDownloadingJobId(job.jobId);
                            void downloadVideoMp4(job.mp4Url!, job.outputFileName)
                              .catch((err) =>
                                setQueueError(err instanceof Error ? err.message : 'Unable to download MP4 video.')
                              )
                              .finally(() => setDownloadingJobId(null));
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#F47B32] text-white rounded-lg hover:bg-[#e06922] disabled:opacity-60"
                        >
                          {downloadingJobId === job.jobId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          {downloadingJobId === job.jobId ? 'Downloading...' : 'Download MP4'}
                        </button>
                      ) : job.status === 'Completed' && !job.jobId.startsWith('browser_job_') ? (
                        <button
                          type="button"
                          onClick={() => onControlJob(job.jobId, 'retry')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold border border-[#25B9E6] text-[#071B4D] rounded-lg hover:bg-sky-50"
                        >
                          <RotateCw className="w-3.5 h-3.5 text-[#25B9E6]" />
                          Re-render MP4
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          job.status === 'Failed'
                            ? 'bg-red-500'
                            : job.status === 'Completed'
                              ? 'bg-emerald-600'
                              : 'bg-[#25B9E6]'
                        }`}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5">{job.currentStepLabel}</p>
                    {job.status === 'Failed' && job.errorMessage && (
                      <div className="mt-2 p-2.5 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Generation failed. {job.errorMessage}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Admin Panel Login Gate
  if (!adminAuthenticated) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center py-8 px-2">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLoginError('');
            setLoginBusy(true);
            try {
              const res = await onAdminLogin(loginUsername.trim(), loginPassword);
              if (!res.ok) {
                setLoginError(res.error || 'Invalid username or password.');
              } else {
                setLoginPassword('');
              }
            } finally {
              setLoginBusy(false);
            }
          }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
        >
          <div className="bg-[#071B4D] px-6 py-5 text-white space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[#25B9E6] text-xs font-bold uppercase tracking-wider">
              <Lock className="w-4 h-4" />
              NATTON SkillX Junior Admin
            </div>
            <h2 className="font-display text-xl font-bold">
              Admin Panel Login
            </h2>
            <p className="text-xs text-slate-300">
              Sign in with your administrator username and password to manage stored Homework &amp; Study Packs, VideoProviders, and brand settings.
            </p>
          </div>

          <div className="p-6 space-y-4">
            {loginError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
                {onAdminGoogleUnlock &&
                  (/404|unavailable|static preview/i.test(loginError) || isAdminUser) && (
                    <button
                      type="button"
                      disabled={loginBusy}
                      onClick={async () => {
                        setLoginError('');
                        setLoginBusy(true);
                        try {
                          const res = await onAdminGoogleUnlock();
                          if (!res.ok) {
                            setLoginError(res.error || 'Unable to verify Google Admin account.');
                          }
                        } finally {
                          setLoginBusy(false);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold rounded-md bg-[#071B4D] text-white hover:bg-[#0B245C] disabled:opacity-60 transition-colors"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#25B9E6]" />
                      {isAdminUser && userEmail
                        ? `Unlock Instantly as ${userEmail}`
                        : 'Unlock with Verified Google Admin Now'}
                    </button>
                  )}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-username-input"
                className="block text-xs font-semibold text-[#071B4D] mb-1.5"
              >
                Username
              </label>
              <input
                id="admin-username-input"
                type="text"
                required
                autoComplete="username"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Enter admin username"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password-input"
                className="block text-xs font-semibold text-[#071B4D] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#071B4D] p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {loginPassword.length > 0 && loginPassword !== loginPassword.trim() && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                  Note: Your password has a leading or trailing space.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] disabled:opacity-60 transition-colors"
            >
              <KeyRound className="w-4 h-4 text-[#25B9E6]" />
              {loginBusy ? 'Verifying...' : 'Sign In to Admin Panel'}
            </button>

            {onAdminGoogleUnlock && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] text-slate-500 text-center">
                  Or verify with your registered Google Admin account
                </p>
                <button
                  type="button"
                  disabled={loginBusy}
                  onClick={async () => {
                    setLoginError('');
                    setLoginBusy(true);
                    try {
                      const res = await onAdminGoogleUnlock();
                      if (!res.ok) {
                        setLoginError(res.error || 'Unable to verify Google Admin account.');
                      }
                    } finally {
                      setLoginBusy(false);
                    }
                  }}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs rounded-lg border disabled:opacity-60 transition-colors ${
                    isAdminUser && userEmail
                      ? 'border-[#25B9E6] bg-[#F5FAFD] text-[#071B4D] font-bold hover:bg-[#25B9E6]/15'
                      : 'border-slate-200 bg-slate-50 text-[#071B4D] font-semibold hover:bg-slate-100'
                  }`}
                >
                  <Shield className="w-4 h-4 text-[#25B9E6]" />
                  {isAdminUser && userEmail
                    ? `Unlock Instantly with Verified Admin (${userEmail})`
                    : 'Unlock with Verified Google Admin'}
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    );
  }

  // Authenticated Admin Panel
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Admin Panel &amp; Stored Curriculum Bank
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Manage stored Homework &amp; Study Decks (Word, PDF &amp; PPTX), VideoProvider engines, and NATTON SkillX Junior outro contact details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>
              Admin Signed In ({adminUsername || userEmail || 'Admin'})
              {isAdminUser && userEmail ? ` · Cloud Verified (${userEmail})` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onAdminLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-[#071B4D] hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out Admin
          </button>
        </div>
      </div>

      {/* Stored Homework & Q&A Bank (Word + PDF Export + Next-Day Revision Tracking) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <BookCheck className="w-5 h-5 text-[#25B9E6] mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display text-base font-bold text-[#071B4D]">
                Stored Home Assignment &amp; Answer Bank ({homeworkPacks.length})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                20–40 fresh Mixed Quiz (MCQ), Fill-in-the-Blanks, and Q&amp;A stored from every lesson video (all different from video questions). Download as Word (.docx) or PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#071B4D] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-[#F5FAFD] cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswersInExport}
                onChange={(e) => setIncludeAnswersInExport(e.target.checked)}
                className="accent-[#071B4D]"
              />
              Include Answer Key in Word / PDF
            </label>
            <button
              type="button"
              onClick={() => setShowAnswersInPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-[#071B4D] hover:bg-slate-50"
            >
              {showAnswersInPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showAnswersInPreview ? 'Hide Answers' : 'Show Answers'}
            </button>
          </div>
        </div>

        {homeworkPacks.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={hwSearch}
              onChange={(e) => setHwSearch(e.target.value)}
              placeholder="Search homework by chapter, sub-topic, or question..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
            />
          </div>
        )}

        {filteredHomework.length === 0 ? (
          <div className="p-6 text-center rounded-lg border border-dashed border-slate-200 bg-[#F5FAFD] text-xs text-slate-500">
            {homeworkPacks.length === 0
              ? 'No chapter homework saved yet. Generate any chapter video in Create Video and its summary + mixed Quiz, Fill-in-the-Blanks & Q&A homework will automatically appear here.'
              : 'No stored homework matches your search filter.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredHomework.map((hw, idx) => {
              const isExpanded = expandedHwIds[hw.id] ?? idx === 0;
              return (
                <div
                  key={hw.id}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                >
                  <div className="p-4 bg-[#F5FAFD] flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-[#071B4D]">
                          {hw.mainTopic}
                        </h4>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            hw.completedForNextDay
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {hw.completedForNextDay ? 'Completed for Next Day' : 'Pending Next-Day Homework'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Teacher &amp; Student: <span className="font-semibold text-[#071B4D]">{hw.teacherName} &amp; {hw.studentName}</span> · {hw.items.length} Questions · Age {hw.ageGroup}
                      </p>
                      {hw.subTopics.length > 0 && (
                        <p className="text-[11px] text-slate-500">
                          Sub-Topics: {hw.subTopics.join(' · ')}
                        </p>
                      )}
                      {hw.previousTopic && (
                        <p className="text-[11px] font-medium text-[#071B4D]">
                          Interlinked Revision from: {hw.previousTopic}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleHomeworkCompleted(hw.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                          hw.completedForNextDay
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-[#071B4D] hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {hw.completedForNextDay ? 'Marked Done' : 'Mark Next-Day Done'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void downloadStudyDeckPptx(hw, includeAnswersInExport)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8]"
                        title="Download same-topic Study Presentation (PPTX) with fresh different Quiz & Blanks"
                      >
                        <Presentation className="w-3.5 h-3.5" />
                        Study PPT (.pptx)
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadStudyDeckPdf(hw, includeAnswersInExport)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#25B9E6] bg-white text-[#071B4D] hover:bg-sky-50"
                        title="Download same-topic Study Companion (PDF) with fresh different Quiz & Blanks"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#25B9E6]" />
                        Study PDF
                      </button>

                      <button
                        type="button"
                        onClick={() => void downloadHomeworkDocx(hw, includeAnswersInExport)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C]"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#25B9E6]" />
                        HW Word (.docx)
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadHomeworkPdf(hw, includeAnswersInExport)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        HW PDF
                      </button>

                      {onWatchJobProject && (
                        <button
                          type="button"
                          onClick={() => onWatchJobProject(hw.projectId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-[#071B4D] hover:bg-slate-50"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Video
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteHomework(hw.id)}
                        className="inline-flex items-center justify-center p-1.5 text-xs rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                        title="Delete homework pack"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHwIds((prev) => ({ ...prev, [hw.id]: !isExpanded }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {isExpanded ? 'Hide Q&A' : 'View Q&A'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (() => {
                    const activePreview = previewModeByHw[hw.id] || 'homework';
                    const previewItems =
                      activePreview === 'study' && hw.studyPracticeItems?.length
                        ? hw.studyPracticeItems
                        : hw.items;
                    return (
                      <div className="p-4 space-y-4 border-t border-slate-100">
                        <div className="p-3 rounded-lg bg-[#071B4D]/5 border border-[#25B9E6]/30">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#071B4D]">
                            Complete Chapter Summary
                          </p>
                          <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                            {hw.lessonSummary}
                          </p>
                        </div>

                        {hw.researchSources && hw.researchSources.length > 0 && (
                          <div className="p-3 rounded-lg bg-[#F5FAFD] border border-slate-200 space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-[#071B4D]">
                              Google / YouTube / Web Research Sources ({hw.researchSources.length})
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {hw.researchSources
                                .filter((src) => /^https?:\/\//i.test(src.url))
                                .map((src, sIdx) => (
                                  <a
                                    key={`${src.url}-${sIdx}`}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] font-medium text-[#071B4D] bg-white border border-[#25B9E6]/40 hover:border-[#25B9E6] rounded-md px-2 py-1 truncate max-w-xs"
                                    title={src.url}
                                  >
                                    {src.title || src.url.replace(/^https?:\/\/(www\.)?/, '')}
                                  </a>
                                ))}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewModeByHw((prev) => ({ ...prev, [hw.id]: 'homework' }))
                            }
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                              activePreview === 'homework'
                                ? 'bg-[#071B4D] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Home Assignment Q&amp;A ({hw.items.length})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewModeByHw((prev) => ({ ...prev, [hw.id]: 'study' }))
                            }
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                              activePreview === 'study'
                                ? 'bg-[#25B9E6] text-[#071B4D]'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Fresh Study PPT/PDF Questions ({(hw.studyPracticeItems || hw.items).length})
                          </button>
                        </div>

                        {activePreview === 'study' && (hw.studyFunFact || hw.studyActivity) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {hw.studyFunFact && (
                              <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-slate-700">
                                <span className="font-bold text-[#C2410C] block mb-0.5">
                                  Discovery Fun Fact
                                </span>
                                {hw.studyFunFact}
                              </div>
                            )}
                            {hw.studyActivity && (
                              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-slate-700">
                                <span className="font-bold text-emerald-800 block mb-0.5">
                                  Hands-On Activity
                                </span>
                                {hw.studyActivity}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="space-y-3">
                          {previewItems.map((item, qIdx) => {
                            const typeBadge =
                              item.type === 'mcq'
                                ? 'Quiz (MCQ)'
                                : item.type === 'fill_blank'
                                  ? 'Fill in the Blank'
                                  : 'Question & Answer';
                            const badgeColor =
                              item.type === 'mcq'
                                ? 'bg-sky-100 text-sky-900'
                                : item.type === 'fill_blank'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-emerald-100 text-emerald-900';

                            return (
                              <div
                                key={item.id}
                                className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${badgeColor}`}>
                                    {typeBadge}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    Sub-Topic: {item.subTopic}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-[#071B4D]">
                                  Q{qIdx + 1}. {item.question}
                                </p>
                                {item.options && item.options.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                    {item.options.map((opt, oIdx) => (
                                      <p key={oIdx} className="text-[11px] text-slate-600 px-2 py-1 rounded bg-slate-50">
                                        ({String.fromCharCode(65 + oIdx)}) {opt}
                                      </p>
                                    ))}
                                  </div>
                                )}
                                {showAnswersInPreview && (
                                  <div className="pt-1.5 mt-1 border-t border-slate-100 text-xs">
                                    <p className="font-semibold text-emerald-800">
                                      Answer: {item.answer}
                                    </p>
                                    {item.explanation && (
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        Note: {item.explanation}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modular VideoProvider Config */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Server className="w-4 h-4 text-[#25B9E6]" />
          <h3 className="font-display text-base font-bold text-[#071B4D]">
            Modular VideoProvider Registry (No Mandatory Gemini API)
          </h3>
        </div>

        <div className="space-y-3">
          {providers.map((prov) => (
            <div
              key={prov.id}
              className="border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#071B4D]">{prov.name}</p>
                  <span className="text-xs font-mono text-slate-500">· {prov.hardwareTarget}</span>
                </div>
                <p className="text-xs text-slate-600">{prov.notes}</p>
                {prov.kind !== 'local_ffmpeg' && prov.kind !== 'webgpu' && (
                  <input
                    value={prov.endpointUrl}
                    onChange={(e) => onUpdateProviderEndpoint(prov.providerKey, e.target.value)}
                    placeholder="Self-hosted inference endpoint URL (optional)"
                    className="mt-2 w-full max-w-md px-3 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => onToggleProvider(prov.providerKey)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  prov.enabled
                    ? 'bg-[#071B4D] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {prov.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Editable Brand Outro & Contact Settings */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveBrandSettings(draftBrand);
          setSavedNotice('Brand settings updated across all future intros, outros, and watermarks.');
          window.setTimeout(() => setSavedNotice(''), 4000);
        }}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold text-[#071B4D] border-b border-slate-100 pb-3">
          Editable Brand Outro & Watermark Defaults
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Organization Name</label>
            <input
              value={draftBrand.organizationName}
              onChange={(e) => setDraftBrand({ ...draftBrand, organizationName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Outro Tagline</label>
            <input
              value={draftBrand.tagline}
              onChange={(e) => setDraftBrand({ ...draftBrand, tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Website (Optional)</label>
            <input
              value={draftBrand.website}
              onChange={(e) => setDraftBrand({ ...draftBrand, website: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Social Handle (Optional)</label>
            <input
              value={draftBrand.socialHandle}
              onChange={(e) => setDraftBrand({ ...draftBrand, socialHandle: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Contact Information (Optional)</label>
            <input
              value={draftBrand.contactInfo}
              onChange={(e) => setDraftBrand({ ...draftBrand, contactInfo: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#071B4D] mb-1">Default Watermark Position</label>
            <select
              value={draftBrand.defaultWatermarkPosition}
              onChange={(e) =>
                setDraftBrand({
                  ...draftBrand,
                  defaultWatermarkPosition: e.target.value as WatermarkPosition,
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Top-left">Top-left</option>
              <option value="Top-right">Top-right</option>
              <option value="Bottom-left">Bottom-left</option>
              <option value="Bottom-right">Bottom-right</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-emerald-700 font-medium">{savedNotice}</p>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] transition-colors"
          >
            Save Brand Settings
          </button>
        </div>
      </form>
    </div>
  );
};
