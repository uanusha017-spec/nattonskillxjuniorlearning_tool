import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Cpu,
  Download,
  Pause,
  Play,
  RotateCw,
  Server,
  Shield,
  Square,
} from 'lucide-react';
import { FUTURE_INDIC_LANGUAGES, MUSIC_LIBRARY, VOICE_LIBRARY } from '../data/studioDefaults.ts';
import { downloadVideoMp4 } from '../lib/downloadVideo.ts';
import type {
  BrandSettings,
  HardwareCapabilities,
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
  isAdminUser: boolean;
  userEmail: string | null;
  onControlJob: (jobId: string, action: 'pause' | 'resume' | 'cancel' | 'retry') => void;
  onToggleProvider: (providerKey: string) => void;
  onUpdateProviderEndpoint: (providerKey: string, endpointUrl: string) => void;
  onSaveBrandSettings: (next: BrandSettings) => void;
  onWatchJobProject?: (projectId: string) => void;
}

export const AdminAndEnginesView: React.FC<Props> = ({
  activeSection,
  jobs,
  capabilities,
  providers,
  brandSettings,
  isAdminUser,
  userEmail,
  onControlJob,
  onToggleProvider,
  onUpdateProviderEndpoint,
  onSaveBrandSettings,
  onWatchJobProject,
}) => {
  const [draftBrand, setDraftBrand] = useState<BrandSettings>(brandSettings);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setDraftBrand(brandSettings);
  }, [brandSettings]);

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
                      {job.status === 'Completed' && job.mp4Url && (
                        <button
                          type="button"
                          onClick={() => void downloadVideoMp4(job.mp4Url!, job.outputFileName)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#F47B32] text-white rounded-lg hover:bg-[#e06922]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download MP4
                        </button>
                      )}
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

  // Admin Panel
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Admin Panel & Provider Architecture
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Configure VideoProvider engines, local/self-hosted inference servers, and editable NATTON SkillX Junior outro contact details.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
          <Shield className="w-4 h-4 text-[#25B9E6]" />
          {isAdminUser
            ? `Verified Admin (${userEmail})`
            : userEmail
              ? `Signed in as ${userEmail} (Read-only preview; Admin role required to persist global settings)`
              : 'Sign in with Google Admin account to persist global settings to Firestore'}
        </div>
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
