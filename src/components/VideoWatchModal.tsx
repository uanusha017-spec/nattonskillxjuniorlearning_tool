import React, { useEffect, useState } from 'react';
import { Edit3, FileText, Presentation, RefreshCw, X } from 'lucide-react';
import { generateSingleThumbnailDataUrl } from '../lib/thumbnailGenerator.ts';
import type {
  BrandSettings,
  CharacterProfile,
  RenderJobState,
  VideoProject,
} from '../types/studio.ts';
import { StagePreviewPlayer } from './StagePreviewPlayer.tsx';

interface Props {
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  brandSettings: BrandSettings;
  renderJob?: RenderJobState | null;
  onClose: () => void;
  onOpenTimeline: () => void;
  onPrepareMp4: () => Promise<RenderJobState | null | void> | void;
  onDownloadStudyPack?: (format: 'pptx' | 'pdf') => void;
}

export const VideoWatchModal: React.FC<Props> = ({
  project,
  character,
  secondaryCharacter,
  brandSettings,
  renderJob,
  onClose,
  onOpenTimeline,
  onPrepareMp4,
  onDownloadStudyPack,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [fallbackThumb, setFallbackThumb] = useState('');

  const thumbIdx = Math.max(0, Math.min(2, Number(project.selectedThumbnailIndex) || 0));
  const selectedThumbUrl =
    renderJob?.thumbnails?.[thumbIdx] || renderJob?.thumbnails?.[0] || fallbackThumb;

  useEffect(() => {
    setSceneIdx(0);
    if (renderJob?.thumbnails && renderJob.thumbnails.length > 0) return;
    let cancelled = false;
    void generateSingleThumbnailDataUrl(project, character, thumbIdx).then((url) => {
      if (!cancelled) setFallbackThumb(url);
    });
    return () => {
      cancelled = true;
    };
  }, [project.id, thumbIdx, character.id, renderJob?.thumbnails]);

  const mp4Ready = renderJob?.status === 'Completed' && Boolean(renderJob.mp4Url);
  const isRendering = renderJob && renderJob.status !== 'Completed' && renderJob.status !== 'Failed';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071B4D]/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Watch ${project.name}`}
    >
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xl my-auto max-h-[95vh] flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 bg-[#F5FAFD] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#071B4D] truncate">
              {project.name}
            </h3>
            <p className="text-[11px] text-slate-600 truncate tabular-nums">
              Age {project.ageGroup} · {project.language} · {project.durationSec}s · {project.aspectRatio}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!mp4Ready && !isRendering && (
              <button
                type="button"
                onClick={onPrepareMp4}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8] whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prepare MP4 Here</span>
                <span className="sm:hidden">Save MP4</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenTimeline}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-[#071B4D] hover:bg-slate-50 whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Editor</span>
              <span className="sm:hidden">Edit</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close video player"
              className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#071B4D]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(mp4Ready || project.status === 'Completed') && onDownloadStudyPack && (
          <div className="px-4 py-2 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-medium text-slate-600">
              After completing the video — download Study Deck (same content + fresh Quiz, Fill-in-the-Blanks &amp; Activity):
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDownloadStudyPack('pptx')}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[#25B9E6] text-[#071B4D] hover:bg-[#20C5D8]"
              >
                <Presentation className="w-3.5 h-3.5" />
                Download Study PPT (.pptx)
              </button>
              <button
                type="button"
                onClick={() => onDownloadStudyPack('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C]"
              >
                <FileText className="w-3.5 h-3.5 text-[#25B9E6]" />
                Download Study PDF (.pdf)
              </button>
            </div>
          </div>
        )}

        <div className="overflow-y-auto p-3 sm:p-4">
          <StagePreviewPlayer
            key={`${project.id}_${mp4Ready ? 'mp4' : 'interactive'}`}
            project={project}
            character={character}
            secondaryCharacter={secondaryCharacter}
            brandSettings={brandSettings}
            renderJob={renderJob}
            selectedThumbnailUrl={selectedThumbUrl}
            initialViewMode={mp4Ready ? 'mp4' : 'interactive'}
            activeSceneIndex={sceneIdx}
            onSelectScene={setSceneIdx}
            onPrepareMp4={onPrepareMp4}
          />
        </div>
      </div>
    </div>
  );
};
