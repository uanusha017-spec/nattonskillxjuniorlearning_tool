import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileText,
  Film,
  FolderKanban,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Presentation,
  RefreshCw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import { downloadVideoMp4, shareVideoMp4 } from '../lib/downloadVideo.ts';
import { generateSingleThumbnailDataUrl } from '../lib/thumbnailGenerator.ts';
import type {
  CharacterProfile,
  RenderJobState,
  VideoProject,
} from '../types/studio.ts';

interface VideoPosterProps {
  project: VideoProject;
  character: CharacterProfile;
  job?: RenderJobState;
  onPosterReady?: (projectId: string, url: string) => void;
}

const VideoPosterThumbnail: React.FC<VideoPosterProps> = ({
  project,
  character,
  job,
  onPosterReady,
}) => {
  const thumbIdx = Math.max(0, Math.min(2, Number(project.selectedThumbnailIndex) || 0));
  const jobThumb = job?.thumbnails?.[thumbIdx] || job?.thumbnails?.[0] || '';
  const [generatedUrl, setGeneratedUrl] = useState<string>('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (jobThumb) {
      onPosterReady?.(project.id, jobThumb);
      return;
    }
    let cancelled = false;
    void generateSingleThumbnailDataUrl(project, character, thumbIdx).then((url) => {
      if (!cancelled && url) {
        setGeneratedUrl(url);
        onPosterReady?.(project.id, url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [project.id, project.topic, project.ageGroup, project.language, project.selectedThumbnailIndex, character.id, jobThumb]);

  const activeSrc = !imgFailed ? jobThumb || generatedUrl : '';
  const fallbackEnv = project.scenes[0]?.environmentImage || '';

  return (
    <div className="relative aspect-video w-full bg-[#071B4D] overflow-hidden">
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={project.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
      ) : fallbackEnv ? (
        <>
          <img
            src={fallbackEnv}
            alt={project.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-[#071B4D]/65 flex flex-col items-center justify-center p-4 text-center">
            <img
              src={NATTON_BRAND_LOGO_URL}
              alt="NATTON SkillX Junior"
              referrerPolicy="no-referrer"
              className="h-7 w-auto bg-white rounded px-2 py-0.5 mb-2 object-contain"
            />
            <p className="text-xs font-bold text-white line-clamp-2">{project.name}</p>
          </div>
        </>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-white">
          <Film className="w-6 h-6 text-[#25B9E6] mb-1.5" />
          <p className="text-xs font-semibold line-clamp-2">{project.name}</p>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#071B4D]/75 via-transparent to-transparent pointer-events-none" />
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-semibold text-white pointer-events-none tabular-nums">
        <span>{project.aspectRatio} · {project.durationSec}s</span>
        <span>{project.scenes.length} scenes</span>
      </div>
    </div>
  );
};

interface Props {
  projects: VideoProject[];
  characters: CharacterProfile[];
  jobs: RenderJobState[];
  onWatchVideo: (project: VideoProject) => void;
  onOpenTimeline: (project: VideoProject) => void;
  onCreateNew: () => void;
  onRenameProject: (project: VideoProject) => void;
  onDuplicateProject: (project: VideoProject) => void;
  onExportJson: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
  onPrepareMp4OnDevice: (project: VideoProject) => Promise<RenderJobState | null | void> | void;
  onDownloadStudyPack: (project: VideoProject, format: 'pptx' | 'pdf') => void;
  onNotice: (msg: string) => void;
}

export const VideoGallerySection: React.FC<Props> = ({
  projects,
  characters,
  jobs,
  onWatchVideo,
  onOpenTimeline,
  onCreateNew,
  onRenameProject,
  onDuplicateProject,
  onExportJson,
  onDeleteProject,
  onPrepareMp4OnDevice,
  onDownloadStudyPack,
  onNotice,
}) => {
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);

  const handleDownloadOrRecoverMp4 = async (proj: VideoProject, job?: RenderJobState) => {
    if (job?.status === 'Completed' && job.mp4Url) {
      setDownloadingId(proj.id);
      try {
        await downloadVideoMp4(job.mp4Url, job.outputFileName);
        return;
      } catch (err) {
        onNotice(
          err instanceof Error
            ? `${err.message} Re-preparing MP4 on this device...`
            : 'Re-preparing MP4 on this device...'
        );
      } finally {
        setDownloadingId(null);
      }
    }

    setPreparingId(proj.id);
    try {
      const result = await onPrepareMp4OnDevice(proj);
      if (result && typeof result === 'object' && result.status === 'Completed' && result.mp4Url) {
        setDownloadingId(proj.id);
        await downloadVideoMp4(result.mp4Url, result.outputFileName);
      }
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to prepare MP4.');
    } finally {
      setPreparingId(null);
      setDownloadingId(null);
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q) ||
        p.language.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const findJobForProject = (proj: VideoProject) =>
    jobs.find((j) => j.projectId === proj.id || (proj.renderJobId && j.jobId === proj.renderJobId));

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Gallery Header & Controls */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <FolderKanban className="w-4 h-4 text-[#25B9E6] shrink-0" />
          <h2 className="font-display text-base font-bold text-[#071B4D] truncate">
            All Generated Videos ({projects.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {projects.length > 0 && (
            <div className="relative flex-1 sm:flex-initial min-w-[170px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search videos..."
                className="w-full sm:w-48 pl-8 pr-3 py-1.5 text-xs bg-[#F5FAFD] border border-slate-200 rounded-lg focus:outline-none focus:border-[#25B9E6]"
              />
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewLayout('grid')}
              aria-label="Grid view"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewLayout === 'grid'
                  ? 'bg-white text-[#071B4D] shadow-xs'
                  : 'text-slate-600 hover:text-[#071B4D]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('list')}
              aria-label="List view"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewLayout === 'list'
                  ? 'bg-white text-[#071B4D] shadow-xs'
                  : 'text-slate-600 hover:text-[#071B4D]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="text-xs font-semibold text-[#25B9E6] hover:text-[#071B4D] whitespace-nowrap shrink-0 px-2 py-1.5"
          >
            + New Video
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No videos yet. Create your first educational video and it will appear across all your devices.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            Create First Video
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          No videos match "{searchQuery}".
        </div>
      ) : viewLayout === 'grid' ? (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((proj) => {
            const char = characters.find((c) => c.id === proj.characterId) || characters[0];
            const job = findJobForProject(proj);
            const mp4Ready = job?.status === 'Completed' && Boolean(job.mp4Url);
            const isRendering =
              job && job.status !== 'Completed' && job.status !== 'Failed';

            return (
              <article
                key={proj.id}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-[#25B9E6] transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onWatchVideo(proj)}
                    className="relative block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#25B9E6]"
                  >
                    <VideoPosterThumbnail project={proj} character={char} job={job} />
                    <span className="absolute inset-0 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <span className="w-12 h-12 rounded-full bg-[#F47B32] text-white flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </span>
                  </button>

                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#071B4D] line-clamp-1">
                        {proj.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                          mp4Ready
                            ? 'text-emerald-700'
                            : isRendering
                              ? 'text-[#20C5D8]'
                              : proj.status === 'Failed'
                                ? 'text-red-600'
                                : 'text-slate-600'
                        }`}
                      >
                        {mp4Ready ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isRendering ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        {mp4Ready
                          ? 'MP4 Ready'
                          : isRendering
                            ? `${job?.progress || 0}%`
                            : proj.status === 'Failed'
                              ? 'Failed'
                              : 'Sync Ready'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {proj.topic}
                    </p>

                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      Age {proj.ageGroup} · {proj.language} · {char.name.split('(')[0].trim()}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(proj)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Watch
                    </button>

                    {mp4Ready && job?.mp4Url ? (
                      <>
                        <button
                          type="button"
                          disabled={downloadingId === proj.id || preparingId === proj.id}
                          onClick={() => void handleDownloadOrRecoverMp4(proj, job)}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                        >
                          {downloadingId === proj.id || preparingId === proj.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          {preparingId === proj.id ? 'Preparing...' : 'MP4'}
                        </button>
                        <button
                          type="button"
                          disabled={sharingId === proj.id}
                          onClick={() => {
                            setSharingId(proj.id);
                            void shareVideoMp4(job.mp4Url!, job.outputFileName, proj.name)
                              .catch((err) =>
                                onNotice(err instanceof Error ? err.message : 'Unable to share video.')
                              )
                              .finally(() => setSharingId(null));
                          }}
                          className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] p-2 rounded-lg border border-slate-200 text-[#071B4D] hover:border-[#25B9E6] transition-colors"
                          title="Share Video"
                        >
                          {sharingId === proj.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadStudyPack(proj, 'pptx')}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 py-1.5 text-[11px] font-semibold rounded-lg bg-[#25B9E6]/20 text-[#071B4D] hover:bg-[#25B9E6]/35 transition-colors whitespace-nowrap shrink-0"
                          title="Download Study Presentation (PPT) with fresh Quiz & Blanks"
                        >
                          <Presentation className="w-3.5 h-3.5 text-[#0E7490]" />
                          PPT
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadStudyPack(proj, 'pdf')}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-[#25B9E6]/60 text-[#071B4D] hover:bg-[#F5FAFD] transition-colors whitespace-nowrap shrink-0"
                          title="Download Study Companion (PDF) with fresh Quiz & Blanks"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#25B9E6]" />
                          PDF
                        </button>
                      </>
                    ) : !isRendering ? (
                      <button
                        type="button"
                        disabled={preparingId === proj.id || downloadingId === proj.id}
                        onClick={() => void handleDownloadOrRecoverMp4(proj, job)}
                        className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#25B9E6] text-[#071B4D] hover:bg-[#F5FAFD] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                        title="Prepare & Download MP4 on this device"
                      >
                        {preparingId === proj.id || downloadingId === proj.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#25B9E6]" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5 text-[#25B9E6]" />
                        )}
                        {preparingId === proj.id ? 'Preparing MP4...' : 'Save MP4'}
                      </button>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenTimeline(proj)}
                      className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      title="Open Scene Editor"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj)}
                      className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                      title="Delete Video"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5FAFD] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Project Name & Topic</th>
                <th className="py-3 px-4 font-semibold hidden md:table-cell">Age / Lang</th>
                <th className="py-3 px-4 font-semibold hidden sm:table-cell">Format</th>
                <th className="py-3 px-4 font-semibold hidden lg:table-cell">Character</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProjects.map((proj) => {
                const char = characters.find((c) => c.id === proj.characterId);
                const job = findJobForProject(proj);
                const mp4Ready = job?.status === 'Completed' && Boolean(job.mp4Url);
                return (
                  <tr key={proj.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#071B4D]">{proj.name}</p>
                      <p className="text-slate-500 truncate max-w-[200px] sm:max-w-xs">{proj.topic}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap hidden md:table-cell">
                      Age {proj.ageGroup} · {proj.language}
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap hidden sm:table-cell">
                      {proj.durationSec}s · {proj.aspectRatio}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap hidden lg:table-cell">
                      {char?.name || proj.characterId}
                    </td>
                    <td className="py-3 px-4 font-semibold whitespace-nowrap">
                      <span
                        className={
                          mp4Ready || proj.status === 'Completed'
                            ? 'text-emerald-700'
                            : proj.status === 'Failed'
                              ? 'text-red-600'
                              : 'text-[#071B4D]'
                        }
                      >
                        {mp4Ready ? 'MP4 Ready' : proj.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onWatchVideo(proj)}
                          className="px-2.5 py-1.5 rounded bg-[#071B4D] text-white font-semibold hover:bg-[#0B245C]"
                        >
                          Watch
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTimeline(proj)}
                          className="px-2 py-1.5 rounded border border-slate-200 text-[#071B4D] font-medium hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        {mp4Ready && job?.mp4Url ? (
                          <>
                            <button
                              type="button"
                              disabled={downloadingId === proj.id || preparingId === proj.id}
                              onClick={() => void handleDownloadOrRecoverMp4(proj, job)}
                              className="p-1.5 rounded border border-slate-200 text-[#F47B32] hover:bg-orange-50 disabled:opacity-60"
                              title="Download MP4"
                            >
                              {downloadingId === proj.id || preparingId === proj.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadStudyPack(proj, 'pptx')}
                              className="px-2 py-1.5 rounded border border-[#25B9E6] text-[#071B4D] font-semibold hover:bg-sky-50 hidden md:inline-flex"
                              title="Download Study PPT (.pptx)"
                            >
                              PPT
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadStudyPack(proj, 'pdf')}
                              className="px-2 py-1.5 rounded border border-slate-200 text-[#071B4D] font-semibold hover:bg-slate-50 hidden md:inline-flex"
                              title="Download Study PDF (.pdf)"
                            >
                              PDF
                            </button>
                          </>
                        ) : job?.status === 'Completed' || job?.status === 'Failed' || !job ? (
                          <button
                            type="button"
                            disabled={preparingId === proj.id}
                            onClick={() => void handleDownloadOrRecoverMp4(proj, job)}
                            className="px-2 py-1.5 rounded border border-[#25B9E6] text-[#071B4D] font-semibold hover:bg-sky-50 disabled:opacity-60"
                            title="Prepare & Download MP4"
                          >
                            {preparingId === proj.id ? 'Preparing...' : 'Save MP4'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onRenameProject(proj)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hidden sm:inline-flex"
                          title="Rename"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(proj)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hidden sm:inline-flex"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportJson(proj)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hidden sm:inline-flex"
                          title="Export JSON"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
