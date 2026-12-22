import React, { useEffect, useState } from 'react';
import {
  BookCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { MUSIC_LIBRARY, NATTON_ENVIRONMENTS, VOICE_LIBRARY } from '../data/studioDefaults.ts';
import { downloadThumbnailJpg, generateClientThumbnailSet } from '../lib/thumbnailGenerator.ts';
import type {
  BrandSettings,
  CharacterProfile,
  HomeworkPack,
  RenderJobState,
  SceneItem,
  VideoProject,
  WatermarkPosition,
} from '../types/studio.ts';
import { StagePreviewPlayer } from './StagePreviewPlayer.tsx';

interface Props {
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  allCharacters: CharacterProfile[];
  brandSettings: BrandSettings;
  renderJob?: RenderJobState | null;
  linkedHomework?: HomeworkPack | null;
  activeSceneIndex: number;
  onSelectScene: (idx: number) => void;
  onUpdateProject: (patch: Partial<VideoProject>) => void;
  onUpdateScene: (sceneIndex: number, patch: Partial<SceneItem>) => void;
  onReorderScenes: (fromIdx: number, toIdx: number) => void;
  onRegenerateSingleScene: (sceneIndex: number) => void;
  onRenderFullVideo: () => Promise<RenderJobState | null | void> | void;
  onOpenHomeworkBank?: () => void;
  isRegeneratingScene: number | null;
}

export const TimelineEditorView: React.FC<Props> = ({
  project,
  character,
  secondaryCharacter,
  allCharacters,
  brandSettings,
  renderJob,
  linkedHomework,
  activeSceneIndex,
  onSelectScene,
  onUpdateProject,
  onUpdateScene,
  onReorderScenes,
  onRegenerateSingleScene,
  onRenderFullVideo,
  onOpenHomeworkBank,
  isRegeneratingScene,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [showPromptInspector, setShowPromptInspector] = useState(false);
  const [fallbackThumbs, setFallbackThumbs] = useState<string[]>([]);
  const [brokenIndices, setBrokenIndices] = useState<Record<number, boolean>>({});

  const activeScene = project.scenes[activeSceneIndex] || project.scenes[0];

  useEffect(() => {
    let cancelled = false;
    setBrokenIndices({});
    void generateClientThumbnailSet(project, character).then((res) => {
      if (!cancelled) setFallbackThumbs(res.dataUrls);
    });
    return () => {
      cancelled = true;
    };
  }, [project.id, project.topic, project.ageGroup, project.language, character.id]);

  const rawThumbs = renderJob?.thumbnails && renderJob.thumbnails.length > 0
    ? renderJob.thumbnails
    : fallbackThumbs;

  const displayThumbs = [0, 1, 2].map((idx) => {
    if (brokenIndices[idx] && fallbackThumbs[idx]) {
      return fallbackThumbs[idx];
    }
    const candidate = rawThumbs[idx] || fallbackThumbs[idx] || '';
    if (!candidate) return '';
    if (candidate.startsWith('data:') || candidate.startsWith('blob:')) {
      return candidate;
    }
    return renderJob?.updatedAt ? `${candidate}?t=${encodeURIComponent(renderJob.updatedAt)}` : candidate;
  });

  const selectedThumbUrl = displayThumbs[project.selectedThumbnailIndex] || displayThumbs[0] || '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#071B4D]">
            Scene Timeline & Studio Editor
          </h2>
          <p className="text-sm text-slate-600">
            Teacher &amp; Student classroom scenes with clear definitions, worked examples, key terms, summary, and stored next-day homework.
          </p>
          {(project.previousTopic || (project.subTopics && project.subTopics.length > 0)) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {project.previousTopic && (
                <span className="px-2 py-0.5 rounded bg-sky-100 text-[#071B4D] font-semibold">
                  Revision Link: {project.previousTopic}
                </span>
              )}
              {project.subTopics && project.subTopics.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                  Sub-Topics: {project.subTopics.join(' · ')}
                </span>
              )}
              {project.researchSources && project.researchSources.length > 0 && (
                <div className="w-full flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-bold text-[#071B4D]">Web Sources:</span>
                  {project.researchSources
                    .filter((src) => /^https?:\/\//i.test(src.url))
                    .slice(0, 5)
                    .map((src, sIdx) => (
                      <a
                        key={`${src.url}-${sIdx}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] px-2 py-0.5 rounded bg-white border border-[#25B9E6]/50 text-[#071B4D] hover:border-[#25B9E6] truncate max-w-[220px]"
                        title={src.url}
                      >
                        {src.title || src.url.replace(/^https?:\/\/(www\.)?/, '')}
                      </a>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {linkedHomework && onOpenHomeworkBank && (
            <button
              type="button"
              onClick={onOpenHomeworkBank}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-[#071B4D]/20 bg-white text-[#071B4D] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <BookCheck className="w-4 h-4 text-[#25B9E6]" />
              Homework &amp; Q&amp;A (Word/PDF)
            </button>
          )}
          <button
            type="button"
            onClick={onRenderFullVideo}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#F47B32] text-white hover:bg-[#e06922] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            Render Complete MP4
          </button>
        </div>
      </div>

      {/* Main Split: Stage Left + Inspector Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-5">
          <StagePreviewPlayer
            project={project}
            character={character}
            secondaryCharacter={secondaryCharacter}
            brandSettings={brandSettings}
            renderJob={renderJob}
            selectedThumbnailUrl={selectedThumbUrl}
            activeSceneIndex={activeSceneIndex}
            onSelectScene={onSelectScene}
            onPrepareMp4={onRenderFullVideo}
          />

          {/* Automatic 3 Thumbnails (Embedded onto MP4 Cover & Frame 0 for Sharing) */}
          {displayThumbs.some(Boolean) && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#071B4D]">
                    Automatic NATTON SkillX Junior Thumbnails (Select 1)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Selected option is embedded directly onto the downloaded MP4 so it appears when sharing videos.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Selected: Option {project.selectedThumbnailIndex + 1}
                  </span>
                  {selectedThumbUrl && (
                    <button
                      type="button"
                      onClick={() => void downloadThumbnailJpg(selectedThumbUrl, project.name, project.selectedThumbnailIndex)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-slate-200 text-[#071B4D] hover:border-[#25B9E6] bg-[#F5FAFD]"
                    >
                      <Download className="w-3 h-3" />
                      Download JPG
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {displayThumbs.map((thumbUrl, idx) => {
                  if (!thumbUrl) return null;
                  const selected = project.selectedThumbnailIndex === idx;
                  return (
                    <button
                      key={`thumb-opt-${idx}`}
                      type="button"
                      onClick={() => onUpdateProject({ selectedThumbnailIndex: idx })}
                      className={`group text-left rounded-lg overflow-hidden border transition-all ${
                        selected
                          ? 'border-[#F47B32] ring-2 ring-[#F47B32]/30'
                          : 'border-slate-200 hover:border-[#25B9E6]'
                      }`}
                    >
                      <div className="aspect-video bg-[#071B4D] relative">
                        <img
                          src={thumbUrl}
                          alt={`Thumbnail Option ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenIndices((prev) => ({ ...prev, [idx]: true }))}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2.5 py-1.5 bg-[#F5FAFD] flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#071B4D]">Option {idx + 1}</span>
                        {selected && <span className="text-[#F47B32] font-semibold">Selected</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quality Control Verification Report */}
          {renderJob?.qualityReport && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-[#071B4D]">
                  Pre-Export Quality Control Audit
                </h3>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    renderJob.qualityReport.overallPassed ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {renderJob.qualityReport.overallPassed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  {renderJob.qualityReport.overallPassed ? 'All Checks Passed' : 'Attention Needed'}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {renderJob.qualityReport.checks.map((item) => (
                  <div key={item.check} className="py-2 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-[#071B4D]">{item.check}</p>
                      <p className="text-slate-500">{item.detail}</p>
                    </div>
                    <span
                      className={`font-semibold shrink-0 ${
                        item.passed ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {item.passed ? 'PASS' : 'FLAG'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Scene + Global Track Controls */}
        <div className="xl:col-span-5 space-y-5">
          {activeScene && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-medium text-[#20C5D8]">
                    Scene {activeScene.order} · {activeScene.sectionType}
                  </p>
                  <h3 className="font-display text-base font-bold text-[#071B4D]">
                    {activeScene.title}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isRegeneratingScene === activeSceneIndex}
                  onClick={() => onRegenerateSingleScene(activeSceneIndex)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#071B4D] text-white hover:bg-[#0B245C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRegeneratingScene === activeSceneIndex ? 'animate-spin' : ''
                    }`}
                  />
                  Regenerate Scene {activeScene.order}
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                  Scene Title
                </label>
                <input
                  value={activeScene.title}
                  onChange={(e) => onUpdateScene(activeSceneIndex, { title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              {project.twoWayDialogueEnabled && activeScene.dialogueTurns && activeScene.dialogueTurns.length > 0 ? (
                <div className="space-y-3">
                  {activeScene.dialogueTurns.map((turn, tIdx) => {
                    const speakerLabel =
                      turn.speaker === 'secondary' && secondaryCharacter
                        ? secondaryCharacter.name.split('(')[0].trim()
                        : character.name.split('(')[0].trim();
                    return (
                      <div key={`${activeScene.id}-turn-${tIdx}`} className="p-3 rounded-lg bg-[#F5FAFD] border border-slate-200 space-y-2">
                        <label className="block text-xs font-semibold text-[#071B4D]">
                          Turn {tIdx + 1} · {speakerLabel} ({turn.speaker === 'primary' ? 'Primary' : 'Co-Host'})
                        </label>
                        <textarea
                          rows={2}
                          value={turn.textEn}
                          onChange={(e) => {
                            const nextTurns = (activeScene.dialogueTurns || []).map((item, idx) =>
                              idx === tIdx ? { ...item, textEn: e.target.value } : item
                            );
                            onUpdateScene(activeSceneIndex, {
                              dialogueTurns: nextTurns,
                              narrationEn: nextTurns.map((x) => x.textEn).join(' '),
                            });
                          }}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg"
                        />
                        {project.language !== 'English' && (
                          <textarea
                            rows={2}
                            value={turn.textKn}
                            onChange={(e) => {
                              const nextTurns = (activeScene.dialogueTurns || []).map((item, idx) =>
                                idx === tIdx ? { ...item, textKn: e.target.value } : item
                              );
                              onUpdateScene(activeSceneIndex, {
                                dialogueTurns: nextTurns,
                                narrationKn: nextTurns.map((x) => x.textKn).join(' '),
                              });
                            }}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                      English Narration & Subtitle Text
                    </label>
                    <textarea
                      rows={3}
                      value={activeScene.narrationEn}
                      onChange={(e) => onUpdateScene(activeSceneIndex, { narrationEn: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>

                  {project.language !== 'English' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                        Kannada Narration & Subtitle Text
                      </label>
                      <textarea
                        rows={2}
                        value={activeScene.narrationKn}
                        onChange={(e) => onUpdateScene(activeSceneIndex, { narrationKn: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                    Highlighted Keyword
                  </label>
                  <input
                    value={activeScene.subtitleKeyword}
                    onChange={(e) =>
                      onUpdateScene(activeSceneIndex, { subtitleKeyword: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                    Duration (seconds)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={activeScene.durationSec}
                    onChange={(e) =>
                      onUpdateScene(activeSceneIndex, {
                        durationSec: Math.max(2, Math.min(60, Number(e.target.value) || 5)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                    Background Environment
                  </label>
                  <select
                    value={activeScene.environmentImage}
                    onChange={(e) =>
                      onUpdateScene(activeSceneIndex, { environmentImage: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {NATTON_ENVIRONMENTS.map((env) => (
                      <option key={env.id} value={env.image}>{env.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#071B4D] mb-1">
                    Transition & Sound Cue
                  </label>
                  <select
                    value={activeScene.transitionType}
                    onChange={(e) =>
                      onUpdateScene(activeSceneIndex, {
                        transitionType: e.target.value as SceneItem['transitionType'],
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Crossfade">Crossfade</option>
                    <option value="Slide Cyan">Slide Cyan</option>
                    <option value="Zoom In">Zoom In</option>
                    <option value="Clean Cut">Clean Cut</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPromptInspector((v) => !v)}
                  className="text-xs font-semibold text-[#25B9E6] hover:text-[#071B4D] transition-colors"
                >
                  {showPromptInspector ? 'Hide Structured Prompt Engine Payload' : 'Inspect Structured Prompt Engine Payload'}
                </button>
                {showPromptInspector && (
                  <div className="mt-3 p-3 rounded-lg bg-[#F5FAFD] border border-slate-200 text-xs space-y-1.5 text-slate-700">
                    <p><span className="font-semibold text-[#071B4D]">Character Identity:</span> {activeScene.structuredPrompt.characterIdentity}</p>
                    <p><span className="font-semibold text-[#071B4D]">Clothing Lock:</span> {activeScene.structuredPrompt.characterClothing}</p>
                    <p><span className="font-semibold text-[#071B4D]">Camera & Lighting:</span> {activeScene.structuredPrompt.camera} · {activeScene.structuredPrompt.lighting}</p>
                    <p><span className="font-semibold text-[#071B4D]">Negative Prompt:</span> {activeScene.structuredPrompt.negativePrompt}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Global Tracks: Voice, Music, Branding & Watermark */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#071B4D]">
              Audio, Branding & Watermark Tracks
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#071B4D] mb-1">Narrator Voice</label>
                <select
                  value={project.voiceStyle}
                  onChange={(e) => onUpdateProject({ voiceStyle: e.target.value as VideoProject['voiceStyle'] })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {VOICE_LIBRARY.map((v) => (
                    <option key={v.id} value={v.name}>{v.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#071B4D] mb-1">Music Track</label>
                <select
                  value={project.musicTrackId}
                  onChange={(e) => onUpdateProject({ musicTrackId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {MUSIC_LIBRARY.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#071B4D] mb-1">Watermark</label>
                <select
                  value={project.watermarkEnabled ? 'on' : 'off'}
                  onChange={(e) => onUpdateProject({ watermarkEnabled: e.target.value === 'on' })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="on">Watermark ON (NATTON Logo)</option>
                  <option value="off">Watermark OFF</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#071B4D] mb-1">Watermark Position</label>
                <select
                  value={project.watermarkPosition}
                  onChange={(e) =>
                    onUpdateProject({ watermarkPosition: e.target.value as WatermarkPosition })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Top-left">Top-left</option>
                  <option value="Top-right">Top-right</option>
                  <option value="Bottom-left">Bottom-left</option>
                  <option value="Bottom-right">Bottom-right</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#071B4D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(project.twoWayDialogueEnabled)}
                  onChange={(e) => onUpdateProject({ twoWayDialogueEnabled: e.target.checked })}
                  className="accent-[#25B9E6]"
                />
                Two-Way Character Dialogue
              </label>
              <div>
                <select
                  value={project.secondaryCharacterId || ''}
                  onChange={(e) => onUpdateProject({ secondaryCharacterId: e.target.value })}
                  disabled={!project.twoWayDialogueEnabled}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                >
                  {allCharacters
                    .filter((c) => c.id !== character.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Co-Host: {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-[#071B4D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.introEnabled}
                  onChange={(e) => onUpdateProject({ introEnabled: e.target.checked })}
                  className="accent-[#25B9E6]"
                />
                Include 2.4s Brand Intro
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-[#071B4D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.outroEnabled}
                  onChange={(e) => onUpdateProject({ outroEnabled: e.target.checked })}
                  className="accent-[#25B9E6]"
                />
                Include 3.0s Brand Outro
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Track Drag-and-Drop Scene Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#25B9E6]" />
            <h3 className="font-display text-sm font-bold text-[#071B4D]">
              Timeline Track ({project.scenes.length} Scenes · Drag to Reorder)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Total Target: {project.durationSec}s
          </span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2">
          {project.scenes.map((scene, idx) => {
            const isSelected = idx === activeSceneIndex;
            return (
              <div
                key={scene.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    onReorderScenes(dragIndex, idx);
                    onSelectScene(idx);
                  }
                  setDragIndex(null);
                }}
                onClick={() => onSelectScene(idx)}
                className={`w-56 shrink-0 rounded-lg border p-3 cursor-pointer transition-all ${
                  isSelected
                    ? 'border-[#25B9E6] bg-[#F5FAFD] ring-2 ring-[#25B9E6]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold mb-2">
                  <span className="text-[#071B4D] tabular-nums">Scene {scene.order}</span>
                  <span className="text-[#F47B32] tabular-nums">{scene.durationSec}s</span>
                </div>
                <div className="aspect-video rounded-md overflow-hidden bg-[#071B4D] relative mb-2">
                  <img
                    src={scene.environmentImage}
                    alt={scene.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <img
                    src={character.referenceImage}
                    alt={character.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-md object-cover border border-[#25B9E6] absolute bottom-1.5 left-1.5"
                  />
                </div>
                <p className="text-xs font-semibold text-[#071B4D] truncate">{scene.title}</p>
                <p className="text-[11px] text-slate-500 truncate">{scene.sectionType}</p>

                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderScenes(idx, idx - 1);
                      }}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                      aria-label="Move scene earlier"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === project.scenes.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderScenes(idx, idx + 1);
                      }}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                      aria-label="Move scene later"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 flex items-center gap-1">
                    <ImageIcon className="w-3 h-3 text-[#20C5D8]" />
                    {scene.transitionType}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
