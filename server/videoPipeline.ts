import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  DEFAULT_BRAND_SETTINGS,
  MUSIC_LIBRARY,
  NATTON_BRAND_LOGO_URL,
} from '../src/data/studioDefaults.ts';
import {
  deriveChalkboardSlide,
  getChikuEmotionAssetUrl,
  getChikuEmotionForSection,
  getPoseAssetUrl,
  getPoseForSection,
  getPoseMouthAnchor,
  getSecondaryPoseForSection,
  resolveEnvironmentUrl,
} from '../src/lib/mascotHelper.ts';
import type {
  AspectRatio,
  BrandSettings,
  CharacterProfile,
  HardwareCapabilities,
  HomeworkPack,
  PipelineStatus,
  RenderJobState,
  SceneItem,
  VideoProject,
  VideoResolution,
  WatermarkPosition,
} from '../src/types/studio.ts';
import { buildOutputFileName } from './promptEngine.ts';
import { runQualityControlChecks } from './qualityControl.ts';
import {
  ensureCharacterVisemeSprites,
  writeCharacterLipSyncConcatFile,
} from './lipSyncEngine.ts';
import { synthesizeHumanNarration, synthesizeTwoWayDialogue } from './voiceEngine.ts';

const execFileAsync = promisify(execFile);

const RENDER_ROOT = path.resolve('/tmp/natton_renders');
const DURABLE_STORE_ROOT = path.join(os.homedir(), '.natton_skillx_store');
const WORKSPACE_ROOT = path.resolve(process.cwd());
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';

fs.mkdirSync(RENDER_ROOT, { recursive: true });
try {
  fs.mkdirSync(DURABLE_STORE_ROOT, { recursive: true });
} catch {
  // Restricted environments without writable home dir still use RENDER_ROOT
}

interface InternalJobRecord {
  state: RenderJobState;
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  brandSettings: BrandSettings;
  jobDir: string;
  segmentPaths: string[];
  paused: boolean;
  cancelled: boolean;
}

const jobs = new Map<string, InternalJobRecord>();
const serverProjects = new Map<string, VideoProject>();
const serverHomeworkBank = new Map<string, HomeworkPack>();
const JOBS_MANIFEST_PATH = path.join(RENDER_ROOT, 'jobs_manifest.json');
const PROJECTS_MANIFEST_PATH = path.join(RENDER_ROOT, 'projects_manifest.json');
const HOMEWORK_MANIFEST_PATH = path.join(RENDER_ROOT, 'homework_manifest.json');
const DURABLE_PROJECTS_MANIFEST_PATH = path.join(DURABLE_STORE_ROOT, 'projects_manifest.json');
const DURABLE_HOMEWORK_MANIFEST_PATH = path.join(DURABLE_STORE_ROOT, 'homework_manifest.json');

function persistJobsManifest(): void {
  try {
    const entries = Array.from(jobs.values()).map((rec) => ({
      state: {
        ...rec.state,
        // Keep manifest compact; thumbnails are rebuilt from disk thumb_*.jpg on restore
        thumbnails: [],
      },
      project: rec.project,
      character: rec.character,
      secondaryCharacter: rec.secondaryCharacter,
      brandSettings: rec.brandSettings,
      jobDir: rec.jobDir,
      segmentPaths: rec.segmentPaths,
    }));
    fs.writeFileSync(JOBS_MANIFEST_PATH, JSON.stringify(entries), 'utf8');
  } catch {
    // Non-fatal disk persistence warning
  }
}

function persistProjectsManifest(): void {
  try {
    const list = Array.from(serverProjects.values()).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    const payload = JSON.stringify(list);
    fs.writeFileSync(PROJECTS_MANIFEST_PATH, payload, 'utf8');
    fs.writeFileSync(DURABLE_PROJECTS_MANIFEST_PATH, payload, 'utf8');
  } catch {
    // Non-fatal disk persistence warning
  }
}

function hydrateThumbnailsForJob(jobDir: string): string[] {
  const thumbs: string[] = [];
  for (let i = 0; i < 3; i++) {
    const fp = path.join(jobDir, `thumb_${i}.jpg`);
    if (fs.existsSync(fp)) {
      try {
        thumbs.push(`data:image/jpeg;base64,${fs.readFileSync(fp).toString('base64')}`);
      } catch {
        // Ignore single broken file
      }
    }
  }
  return thumbs;
}

function persistHomeworkManifest(): void {
  try {
    const list = Array.from(serverHomeworkBank.values()).sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
    const payload = JSON.stringify(list);
    fs.writeFileSync(HOMEWORK_MANIFEST_PATH, payload, 'utf8');
    fs.writeFileSync(DURABLE_HOMEWORK_MANIFEST_PATH, payload, 'utf8');
  } catch {
    // Non-fatal disk persistence warning
  }
}

function restoreManifestsFromDisk(): void {
  for (const hwManifestPath of [DURABLE_HOMEWORK_MANIFEST_PATH, HOMEWORK_MANIFEST_PATH]) {
    try {
      if (fs.existsSync(hwManifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(hwManifestPath, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const h of parsed) {
            if (h && typeof h.id === 'string' && Array.isArray(h.items)) {
              const prev = serverHomeworkBank.get(h.id);
              if (!prev || (h.updatedAt || '') >= (prev.updatedAt || '')) {
                serverHomeworkBank.set(h.id, h as HomeworkPack);
              }
            }
          }
        }
      }
    } catch {
      // Ignore corrupt homework manifest
    }
  }

  for (const projManifestPath of [DURABLE_PROJECTS_MANIFEST_PATH, PROJECTS_MANIFEST_PATH]) {
    try {
      if (fs.existsSync(projManifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(projManifestPath, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const p of parsed) {
            if (p && typeof p.id === 'string') {
              const prev = serverProjects.get(p.id);
              if (!prev || (p.updatedAt || '') >= (prev.updatedAt || '')) {
                serverProjects.set(p.id, p as VideoProject);
              }
            }
          }
        }
      }
    } catch {
      // Ignore corrupt manifest
    }
  }

  try {
    if (fs.existsSync(JOBS_MANIFEST_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(JOBS_MANIFEST_PATH, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item?.state?.jobId || !item.jobDir) continue;
          const outMp4 = path.join(item.jobDir, 'final.mp4');
          const hasMp4 = fs.existsSync(outMp4);
          if (item.state.status === 'Completed' && !hasMp4) continue;
          const restoredState: RenderJobState = {
            ...item.state,
            thumbnails: hydrateThumbnailsForJob(item.jobDir),
            ...(hasMp4
              ? {
                  status: 'Completed',
                  progress: 100,
                  mp4Url: `/api/jobs/${item.state.jobId}/video`,
                  fileSizeBytes: fs.statSync(outMp4).size,
                }
              : item.state.status !== 'Failed'
                ? {
                    status: 'Failed',
                    errorMessage: 'Server restarted mid-render. Click Retry to finish.',
                  }
                : {}),
          };
          jobs.set(restoredState.jobId, {
            state: restoredState,
            project: item.project,
            character: item.character,
            secondaryCharacter: item.secondaryCharacter,
            brandSettings: item.brandSettings || DEFAULT_BRAND_SETTINGS,
            jobDir: item.jobDir,
            segmentPaths: Array.isArray(item.segmentPaths) ? item.segmentPaths : [],
            paused: false,
            cancelled: false,
          });
        }
      }
    }
  } catch {
    // Ignore corrupt jobs manifest
  }
}

restoreManifestsFromDisk();

function sanitizeJobId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 80) {
    throw new Error('Invalid render job identifier.');
  }
  return cleaned;
}

export function getConfinedJobDir(jobId: string): string {
  const safeId = sanitizeJobId(jobId);
  const resolved = path.resolve(RENDER_ROOT, safeId);
  if (!resolved.startsWith(RENDER_ROOT + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function resolvePublicAssetPath(assetUrl: string): string {
  const cleanUrl = assetUrl.replace(/^\/+/, '');
  let candidate = path.resolve(WORKSPACE_ROOT, cleanUrl);
  if (!fs.existsSync(candidate) && cleanUrl.startsWith('assets/')) {
    candidate = path.resolve(WORKSPACE_ROOT, 'public', cleanUrl);
  }
  const publicRoot = path.resolve(WORKSPACE_ROOT, 'public');
  const srcAssetsRoot = path.resolve(WORKSPACE_ROOT, 'src', 'assets');
  const insidePublic = candidate.startsWith(publicRoot + path.sep);
  const insideSrcAssets = candidate.startsWith(srcAssetsRoot + path.sep);
  if (!insidePublic && !insideSrcAssets) {
    throw new Error('Asset path outside approved directories.');
  }
  if (!fs.existsSync(candidate)) {
    // Fallback to Junior mascot or classroom
    return path.resolve(WORKSPACE_ROOT, 'public', NATTON_BRAND_LOGO_URL.replace(/^\/+/, ''));
  }
  return candidate;
}

function getDimensions(aspectRatio: AspectRatio, resolution: VideoResolution): { width: number; height: number } {
  const isFullHd = resolution === '1080p' || resolution === '4K';
  if (aspectRatio === '9:16') {
    return isFullHd ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
  }
  if (aspectRatio === '1:1') {
    return isFullHd ? { width: 1080, height: 1080 } : { width: 720, height: 720 };
  }
  return isFullHd ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

function wrapSubtitleLines(text: string, maxChars: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current.length > 0) {
      lines.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current.trim());
  return lines.slice(0, 3).join('\n');
}

function getWatermarkOverlayCoords(pos: WatermarkPosition, margin = 24): string {
  switch (pos) {
    case 'Top-left':
      return `${margin}:${margin}`;
    case 'Bottom-left':
      return `${margin}:H-h-${margin}`;
    case 'Bottom-right':
      return `W-w-${margin}:H-h-${margin}`;
    case 'Top-right':
    default:
      return `W-w-${margin}:${margin}`;
  }
}

export async function detectHardwareCapabilities(): Promise<HardwareCapabilities> {
  let ffmpegAvailable = false;
  let ffmpegVersion = 'Unavailable';
  let ffprobeAvailable = false;
  let gpuDetected = false;
  let gpuName = 'No local CUDA/NVENC GPU detected';

  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-version']);
    ffmpegAvailable = true;
    ffmpegVersion = stdout.split('\n')[0]?.trim() || 'FFmpeg available';
  } catch {
    ffmpegAvailable = false;
  }

  try {
    await execFileAsync('ffprobe', ['-version']);
    ffprobeAvailable = true;
  } catch {
    ffprobeAvailable = false;
  }

  try {
    const { stdout } = await execFileAsync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader']);
    const name = stdout.trim();
    if (name) {
      gpuDetected = true;
      gpuName = name;
    }
  } catch {
    gpuDetected = false;
  }

  const totalMemoryMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMemoryMb = Math.round(os.freemem() / (1024 * 1024));

  return {
    ffmpegAvailable,
    ffmpegVersion,
    ffprobeAvailable,
    gpuDetected,
    gpuName,
    cpuCount: os.cpus().length,
    totalMemoryMb,
    freeMemoryMb,
    activeEngineMode: ffmpegAvailable
      ? gpuDetected
        ? 'FFmpeg + Local GPU Acceleration'
        : 'Built-in FFmpeg CPU Compositor'
      : 'Inference Engine Offline',
    notice: ffmpegAvailable
      ? gpuDetected
        ? 'Local GPU and FFmpeg detected. Unlimited local rendering available subject to hardware capacity.'
        : 'Local FFmpeg rendering engine active. No local GPU detected — external or self-hosted GPU diffusion models can be connected in Admin Settings.'
      : 'Video generation requires an available local or configured inference engine.',
  };
}

async function renderIntroSegment(params: {
  outPath: string;
  jobDir: string;
  width: number;
  height: number;
  fps: number;
  projectTitle: string;
  language: VideoProject['language'];
  voiceStyle: VideoProject['voiceStyle'];
  ageGroup: VideoProject['ageGroup'];
  logoPath: string;
  posterThumbPath?: string;
}): Promise<void> {
  const titleFile = path.join(params.jobDir, 'intro_title.txt');
  const subFile = path.join(params.jobDir, 'intro_sub.txt');
  fs.writeFileSync(titleFile, params.projectTitle.slice(0, 64), 'utf8');
  fs.writeFileSync(subFile, 'NATTON SkillX Junior Future Learning World', 'utf8');

  const shortTopic = params.projectTitle.replace(/\s+/g, ' ').trim().slice(0, 48);
  const introSpeech = await synthesizeHumanNarration({
    narrationEn: `Welcome to NATTON SkillX Junior! Today's lesson: ${shortTopic}.`,
    narrationKn: `ನ್ಯಾಟನ್ ಸ್ಕಿಲ್‌ಎಕ್ಸ್ ಜೂನಿಯರ್‌ಗೆ ಸ್ವಾಗತ! ಇಂದಿನ ಪಾಠ: ${shortTopic}.`,
    language: params.language === 'Kannada' ? 'Kannada' : 'English',
    voiceStyle: params.voiceStyle,
    ageGroup: params.ageGroup,
  });
  const introDur = Math.max(2.8, Number((introSpeech.durationSec + 0.45).toFixed(2)));

  const logoW = Math.round(params.width * 0.5);
  const barW = Math.round(params.width * 0.42);
  const barX = Math.round((params.width - barW) / 2);
  const barY = Math.round(params.height * 0.62);
  const titleY = Math.round(params.height * 0.69);
  const subY = Math.round(params.height * 0.77);

  const hasPoster = Boolean(params.posterThumbPath && fs.existsSync(params.posterThumbPath));
  const introFilters: string[] = [
    `[1:v]scale=${logoW}:-1,format=rgba,fade=t=in:st=0.55:d=0.35[logo]`,
    `[0:v][logo]overlay=(W-w)/2:H*0.26[bg1]`,
    `[bg1]drawbox=x=${barX}:y=${barY}:w=${barW}:h=6:color=0x25B9E6:t=fill,` +
      `drawbox=x=${barX}:y=${barY}:w=${Math.round(barW * 0.35)}:h=6:color=0xF47B32:t=fill,` +
      `drawtext=fontfile=${FONT_BOLD}:textfile=${titleFile}:fontcolor=0x071B4D:fontsize=${Math.round(params.width * 0.032)}:x=(w-text_w)/2:y=${titleY},` +
      `drawtext=fontfile=${FONT_REGULAR}:textfile=${subFile}:fontcolor=0x20C5D8:fontsize=${Math.round(params.width * 0.02)}:x=(w-text_w)/2:y=${subY}[card]`,
  ];

  if (hasPoster) {
    introFilters.push(
      `[4:v]scale=${params.width}:${params.height}:force_original_aspect_ratio=decrease,pad=${params.width}:${params.height}:(ow-iw)/2:(oh-ih)/2:0x071B4D,setsar=1[poster]`,
      `[card][poster]overlay=0:0:enable='lt(t,0.65)'[vout]`
    );
  } else {
    introFilters.push(`[card]null[vout]`);
  }

  introFilters.push(
    `[3:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${introDur},volume=1.55[voice]`,
    `[2:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.35[chime]`,
    `[voice][chime]amix=inputs=2:duration=first:normalize=0[aout]`
  );

  const args: string[] = [
    '-y',
    '-f', 'lavfi', '-i', `color=c=0xF5FAFD:s=${params.width}x${params.height}:d=${introDur}:r=${params.fps}`,
    '-loop', '1', '-t', String(introDur), '-i', params.logoPath,
    '-f', 'lavfi', '-i', `aevalsrc=0.05*sin(2*PI*523.25*t)*exp(-1.5*t)+0.04*sin(2*PI*659.25*t)*exp(-1.2*(t-0.25)):d=${introDur}:s=44100`,
    '-i', introSpeech.wavPath,
  ];
  if (hasPoster && params.posterThumbPath) {
    args.push('-loop', '1', '-t', String(introDur), '-i', params.posterThumbPath);
  }
  args.push(
    '-filter_complex', introFilters.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-t', String(introDur),
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    params.outPath
  );

  await execFileAsync('ffmpeg', args);
}

async function renderOutroSegment(params: {
  outPath: string;
  jobDir: string;
  width: number;
  height: number;
  fps: number;
  brand: BrandSettings;
  language: VideoProject['language'];
  voiceStyle: VideoProject['voiceStyle'];
  ageGroup: VideoProject['ageGroup'];
  logoPath: string;
}): Promise<void> {
  const tagFile = path.join(params.jobDir, 'outro_tag.txt');
  const contactFile = path.join(params.jobDir, 'outro_contact.txt');
  fs.writeFileSync(tagFile, params.brand.tagline || 'Learn. Explore. Create. Innovate.', 'utf8');
  const contactLine = [params.brand.website, params.brand.socialHandle, params.brand.contactInfo]
    .filter(Boolean)
    .join('  |  ');
  fs.writeFileSync(contactFile, contactLine || 'NATTON SkillX Junior', 'utf8');

  const outroSpeech = await synthesizeHumanNarration({
    narrationEn: 'Thanks for learning with NATTON SkillX Junior! Keep exploring and creating.',
    narrationKn: 'ನ್ಯಾಟನ್ ಸ್ಕಿಲ್‌ಎಕ್ಸ್ ಜೂನಿಯರ್ ಜೊತೆ ಕಲಿತಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು!',
    language: params.language === 'Kannada' ? 'Kannada' : 'English',
    voiceStyle: params.voiceStyle,
    ageGroup: params.ageGroup,
  });
  const outroDur = Math.max(2.8, Number((outroSpeech.durationSec + 0.4).toFixed(2)));

  const cardW = Math.round(params.width * 0.66);
  const cardH = Math.round(params.height * 0.34);
  const cardX = Math.round((params.width - cardW) / 2);
  const cardY = Math.round(params.height * 0.18);
  const logoW = Math.round(cardW * 0.72);

  const filter = [
    `[0:v]drawbox=x=${cardX}:y=${cardY}:w=${cardW}:h=${cardH}:color=0xFFFFFF:t=fill,` +
      `drawbox=x=${cardX}:y=${cardY + cardH - 6}:w=${cardW}:h=6:color=0x25B9E6:t=fill[bgCard]`,
    `[1:v]scale=${logoW}:-1,format=rgba[logo]`,
    `[bgCard][logo]overlay=(W-w)/2:${cardY + Math.round(cardH * 0.18)}[withLogo]`,
    `[withLogo]drawtext=fontfile=${FONT_BOLD}:textfile=${tagFile}:fontcolor=0xFFFFFF:fontsize=${Math.round(params.width * 0.028)}:x=(w-text_w)/2:y=${Math.round(params.height * 0.62)},` +
      `drawtext=fontfile=${FONT_REGULAR}:textfile=${contactFile}:fontcolor=0x20C5D8:fontsize=${Math.round(params.width * 0.017)}:x=(w-text_w)/2:y=${Math.round(params.height * 0.72)}[vout]`,
    `[3:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${outroDur},volume=1.55[voice]`,
    `[2:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.35[chime]`,
    `[voice][chime]amix=inputs=2:duration=first:normalize=0[aout]`,
  ].join(';');

  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'lavfi', '-i', `color=c=0x071B4D:s=${params.width}x${params.height}:d=${outroDur}:r=${params.fps}`,
    '-loop', '1', '-t', String(outroDur), '-i', params.logoPath,
    '-f', 'lavfi', '-i', `aevalsrc=0.04*sin(2*PI*392.00*t)+0.03*sin(2*PI*523.25*t):d=${outroDur}:s=44100`,
    '-i', outroSpeech.wavPath,
    '-filter_complex', filter,
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-t', String(outroDur),
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    params.outPath,
  ]);
}

function escapeImText(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/%/g, '%%');
}

function wrapLinesArray(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current.length > 0) {
      lines.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current.trim());
  return lines.slice(0, maxLines);
}

async function renderByjusChalkboardOverlayPng(params: {
  outPng: string;
  boardW: number;
  boardH: number;
  isWide: boolean;
  scene: SceneItem;
  projectTopic: string;
  emotionIconPath: string;
  revealAnswer?: boolean;
}): Promise<void> {
  const { outPng, boardW, boardH, isWide, scene, projectTopic, emotionIconPath, revealAnswer } = params;
  const slide = deriveChalkboardSlide(scene, projectTopic, { revealAnswer });
  const pad = isWide ? 14 : 16;
  const headerPx = Math.max(11, Math.round(boardW * 0.024));
  const titlePx = Math.max(14, Math.round(boardW * 0.032));
  const emoSz = Math.round(boardW * (isWide ? 0.092 : 0.095));

  const args: string[] = ['-size', `${boardW}x${boardH}`, 'xc:none'];

  args.push(
    '-fill', 'rgba(22,74,52,0.96)',
    '-stroke', '#C97B36',
    '-strokewidth', isWide ? '5' : '4',
    '-draw', `roundrectangle 2,2 ${boardW - 3},${boardH - 3} 14,14`
  );

  args.push(
    '-stroke', 'none',
    '-font', FONT_BOLD,
    '-pointsize', String(headerPx),
    '-fill', slide.answerRevealed ? '#6EE7B7' : '#FDE047',
    '-annotate', `+${pad}+${pad + headerPx}`, escapeImText(slide.headerTag),
    '-pointsize', String(titlePx),
    '-fill', '#FFFFFF',
    '-annotate', `+${pad}+${pad + headerPx + titlePx + 6}`, escapeImText(slide.boardTitle.slice(0, 44))
  );

  const nCount = slide.nodes.length;
  const cardsY = pad + headerPx + titlePx + 14;
  const takeawayH = Math.max(20, Math.round(boardH * 0.15));
  const cardsH = Math.max(48, boardH - takeawayH - cardsY - 8);
  const gap = isWide ? 8 : 10;
  const cardW = Math.floor((boardW - pad * 2 - gap * (nCount - 1)) / nCount);
  const badgeSz = Math.max(16, Math.round(boardW * 0.036));
  const headingPx = Math.max(10, Math.round(boardW * 0.019));
  const detailPx = Math.max(9, Math.round(boardW * 0.02));
  const detailMaxChars = isWide ? (nCount === 3 ? 21 : 30) : (nCount === 3 ? 20 : 28);

  slide.nodes.forEach((node, idx) => {
    const nx = pad + idx * (cardW + gap);
    const isAnswerCard = Boolean(slide.answerRevealed && idx === nCount - 1);
    const isHighlight = isAnswerCard || idx === 0 || idx === nCount - 1;
    args.push(
      '-fill', isAnswerCard ? 'rgba(6,95,70,0.92)' : isHighlight ? 'rgba(15,55,37,0.88)' : 'rgba(255,255,255,0.12)',
      '-stroke', isAnswerCard ? '#34D399' : isHighlight ? '#FDE047' : 'rgba(255,255,255,0.28)',
      '-strokewidth', isHighlight ? '2' : '1',
      '-draw', `roundrectangle ${nx},${cardsY} ${nx + cardW},${cardsY + cardsH} 7,7`,
      '-stroke', 'none',
      '-fill', isAnswerCard ? '#34D399' : isHighlight ? '#FDE047' : '#38BDF8',
      '-draw', `roundrectangle ${nx + 6},${cardsY + 6} ${nx + 6 + badgeSz},${cardsY + 6 + badgeSz} 4,4`,
      '-font', FONT_BOLD,
      '-pointsize', String(Math.max(10, Math.round(badgeSz * 0.62))),
      '-fill', '#071B4D',
      '-annotate', `+${nx + 6 + Math.round(badgeSz * 0.22)}+${cardsY + 6 + Math.round(badgeSz * 0.76)}`, escapeImText(node.badge),
      '-pointsize', String(headingPx),
      '-fill', '#FDE047',
      '-annotate', `+${nx + 10 + badgeSz}+${cardsY + 6 + Math.round(badgeSz * 0.74)}`, escapeImText(node.heading.slice(0, 18)),
      '-font', FONT_REGULAR,
      '-pointsize', String(detailPx),
      '-fill', '#FFFFFF'
    );

    const lines = wrapLinesArray(node.detail, detailMaxChars, 5);
    lines.forEach((ln, lIdx) => {
      args.push(
        '-annotate',
        `+${nx + 8}+${cardsY + badgeSz + 20 + lIdx * Math.max(13, detailPx + 4)}`,
        escapeImText(ln)
      );
    });
  });

  const stripY = boardH - takeawayH - 4;
  args.push(
    '-fill', 'rgba(0,0,0,0.28)',
    '-stroke', 'none',
    '-draw', `roundrectangle ${pad},${stripY} ${boardW - pad},${stripY + takeawayH} 5,5`,
    '-font', FONT_BOLD,
    '-pointsize', String(Math.max(10, Math.round(boardW * 0.022))),
    '-fill', '#5EEAD4',
    '-annotate', `+${pad + 8}+${stripY + Math.round(takeawayH * 0.7)}`, escapeImText(slide.takeawayLine.slice(0, 44))
  );

  if (fs.existsSync(emotionIconPath)) {
    args.push(
      '(', emotionIconPath, '-background', 'none', '-resize', `${emoSz}x${emoSz}`, ')',
      '-gravity', 'northeast',
      '-geometry', `+${pad}+${Math.max(4, pad - 2)}`,
      '-compose', 'Over',
      '-composite'
    );
  }

  args.push(`PNG32:${outPng}`);
  await execFileAsync('convert', args);
}

async function renderSceneSegment(params: {
  outPath: string;
  jobDir: string;
  scene: SceneItem;
  sceneIndex: number;
  totalScenes: number;
  width: number;
  height: number;
  fps: number;
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  logoPath: string;
}): Promise<void> {
  const { scene, width, height, fps, project, character, secondaryCharacter } = params;
  const envPath = resolvePublicAssetPath(resolveEnvironmentUrl(scene.environmentImage));
  const pPose = getPoseForSection(scene.sectionType, scene.order);
  const charPath = resolvePublicAssetPath(getPoseAssetUrl(character, pPose));
  const pAnchor = getPoseMouthAnchor(character, pPose);
  const useTwoWay = Boolean(
    project.twoWayDialogueEnabled &&
      secondaryCharacter &&
      scene.dialogueTurns &&
      scene.dialogueTurns.length > 0
  );

  let wavPath = '';
  let speechDurationSec = scene.durationSec;
  let primaryVisemes = [] as Awaited<ReturnType<typeof synthesizeHumanNarration>>['visemes'];
  let secondaryVisemes = [] as Awaited<ReturnType<typeof synthesizeHumanNarration>>['visemes'];
  let answerRevealSec: number | null = null;

  if (useTwoWay && secondaryCharacter && scene.dialogueTurns) {
    const dlg = await synthesizeTwoWayDialogue({
      turns: scene.dialogueTurns,
      language: project.language,
      primaryVoiceStyle: project.voiceStyle,
      secondaryVoiceStyle: secondaryCharacter.voiceStyle,
      ageGroup: project.ageGroup,
    });
    wavPath = dlg.wavPath;
    speechDurationSec = dlg.durationSec;
    primaryVisemes = dlg.primaryVisemes;
    secondaryVisemes = dlg.secondaryVisemes;
    if (
      scene.sectionType === 'Interactive Question' &&
      dlg.turns.length >= 3 &&
      typeof dlg.turns[2]?.startSec === 'number'
    ) {
      answerRevealSec = Number(dlg.turns[2].startSec.toFixed(2));
    }
  } else {
    const speech = await synthesizeHumanNarration({
      narrationEn: scene.narrationEn,
      narrationKn: scene.narrationKn,
      language: project.language,
      voiceStyle: project.voiceStyle,
      ageGroup: project.ageGroup,
    });
    wavPath = speech.wavPath;
    speechDurationSec = speech.durationSec;
    primaryVisemes = speech.visemes;
  }

  const dur = Math.max(2.5, Number((speechDurationSec + 0.45).toFixed(2)), scene.durationSec);

  const headerFile = path.join(params.jobDir, `scene_${params.sceneIndex}_header.txt`);
  const titleFile = path.join(params.jobDir, `scene_${params.sceneIndex}_title.txt`);
  const keywordFile = path.join(params.jobDir, `scene_${params.sceneIndex}_kw.txt`);
  const subFile = path.join(params.jobDir, `scene_${params.sceneIndex}_sub.txt`);

  fs.writeFileSync(
    headerFile,
    `NATTON SkillX Junior · Online Recorded Class  |  Lesson ${params.sceneIndex + 1}/${params.totalScenes}: ${scene.sectionType}`,
    'utf8'
  );
  const castTitle =
    useTwoWay && secondaryCharacter
      ? `${character.name.split('(')[0].trim()} (Teacher) & ${secondaryCharacter.name.split('(')[0].trim()} (Student)  |  ${scene.title.slice(0, 34)}`
      : `${character.name}  |  ${scene.title.slice(0, 48)}`;
  fs.writeFileSync(titleFile, castTitle, 'utf8');
  fs.writeFileSync(keywordFile, (scene.subtitleKeyword || 'LEARN').toUpperCase(), 'utf8');

  const wrapWidth = project.aspectRatio === '9:16' ? 28 : project.aspectRatio === '1:1' ? 32 : 54;
  const subText = wrapSubtitleLines(scene.narrationEn, wrapWidth);
  fs.writeFileSync(subFile, subText, 'utf8');

  const headerH = Math.round(height * 0.085);
  const subBoxH = Math.round(height * 0.24);
  const subBoxY = height - subBoxH;
  const isWide = project.aspectRatio === '16:9';

  const boardX = isWide ? Math.round(width * 0.23) : Math.round(width * 0.05);
  const boardY = isWide ? Math.round(headerH + height * 0.03) : Math.round(headerH + height * 0.032);
  const boardW = isWide ? Math.round(width * 0.54) : Math.round(width * 0.90);
  const boardH = isWide ? Math.round(height * 0.53) : Math.round(height * 0.27);
  const boardPngPath = path.join(params.jobDir, `scene_${params.sceneIndex}_board.png`);
  const boardAnswerPngPath = path.join(params.jobDir, `scene_${params.sceneIndex}_board_ans.png`);
  const emotionIconPath = resolvePublicAssetPath(
    getChikuEmotionAssetUrl(getChikuEmotionForSection(scene.sectionType))
  );
  const emotionCheckPath = resolvePublicAssetPath(getChikuEmotionAssetUrl('check'));

  if (answerRevealSec !== null) {
    await Promise.all([
      renderByjusChalkboardOverlayPng({
        outPng: boardPngPath,
        boardW,
        boardH,
        isWide,
        scene,
        projectTopic: project.topic || project.name,
        emotionIconPath,
        revealAnswer: false,
      }),
      renderByjusChalkboardOverlayPng({
        outPng: boardAnswerPngPath,
        boardW,
        boardH,
        isWide,
        scene,
        projectTopic: project.topic || project.name,
        emotionIconPath: emotionCheckPath,
        revealAnswer: true,
      }),
    ]);
  } else {
    await renderByjusChalkboardOverlayPng({
      outPng: boardPngPath,
      boardW,
      boardH,
      isWide,
      scene,
      projectTopic: project.topic || project.name,
      emotionIconPath,
      revealAnswer: true,
    });
  }

  const charTargetH = useTwoWay
    ? project.aspectRatio === '9:16'
      ? Math.round(height * 0.34)
      : project.aspectRatio === '1:1'
        ? Math.round(height * 0.38)
        : Math.round(height * 0.48)
    : project.aspectRatio === '9:16'
      ? Math.round(height * 0.38)
      : Math.round(height * 0.52);

  const primarySpriteResult = await ensureCharacterVisemeSprites({
    character,
    characterImagePath: charPath,
    targetHeight: charTargetH,
    anchorOverride: pAnchor,
    mirror: false,
  });
  const charConcatPath = path.join(params.jobDir, `scene_${params.sceneIndex}_lipsync.txt`);
  writeCharacterLipSyncConcatFile({
    concatFilePath: charConcatPath,
    sprites: primarySpriteResult.sprites,
    visemes: primaryVisemes,
    totalDurationSec: dur,
  });

  const footY = subBoxY - 8;
  const pCenterX = useTwoWay
    ? Math.round(width * (project.aspectRatio === '9:16' ? 0.23 : 0.125))
    : project.aspectRatio === '9:16'
      ? Math.round(width * 0.5)
      : Math.round(width * 0.15);
  const charX = Math.max(8, Math.round(pCenterX - primarySpriteResult.width / 2));
  const charY = footY - primarySpriteResult.height;

  const wmCoords = getWatermarkOverlayCoords(project.watermarkPosition, 18);
  const wmWidth = Math.round(width * 0.14);

  const musicTrack = MUSIC_LIBRARY.find((m) => m.id === project.musicTrackId) || MUSIC_LIBRARY[0];
  const baseFreq = musicTrack.baseFreq * (1 + (params.sceneIndex % 4) * 0.125);
  const fifthFreq = baseFreq * 1.498;
  const audioExpr = `0.04*sin(2*PI*${baseFreq.toFixed(2)}*t)+0.025*sin(2*PI*${fifthFreq.toFixed(2)}*t)*(0.6+0.4*sin(2*PI*2*t))`;

  const inputArgs: string[] = [
    '-y',
    '-loop', '1', '-t', String(dur), '-i', envPath,
    '-f', 'concat', '-safe', '0', '-i', charConcatPath,
    '-loop', '1', '-t', String(dur), '-i', params.logoPath,
    '-i', wavPath,
    '-f', 'lavfi', '-i', `aevalsrc=${audioExpr}:d=${dur}:s=44100`,
    '-loop', '1', '-t', String(dur), '-i', boardPngPath,
  ];

  const filterParts: string[] = [
    `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,` +
      `drawbox=x=0:y=0:w=${width}:h=${headerH}:color=0x071B4D@0.88:t=fill,` +
      `drawbox=x=0:y=${subBoxY}:w=${width}:h=${subBoxH}:color=0x071B4D@0.94:t=fill,` +
      `drawbox=x=0:y=${subBoxY}:w=${width}:h=4:color=0x25B9E6:t=fill[bgBase]`,
  ];

  if (answerRevealSec !== null && fs.existsSync(boardAnswerPngPath)) {
    const ansInputIdx = 6;
    inputArgs.push('-loop', '1', '-t', String(dur), '-i', boardAnswerPngPath);
    filterParts.push(
      `[5:v]format=rgba[boardQ]`,
      `[${ansInputIdx}:v]format=rgba[boardA]`,
      `[bgBase][boardQ]overlay=x=${boardX}:y=${boardY}:enable='lt(t,${answerRevealSec})'[bgBoardQ]`,
      `[bgBoardQ][boardA]overlay=x=${boardX}:y=${boardY}:enable='gte(t,${answerRevealSec})'[bgWithBoard]`
    );
  } else {
    filterParts.push(
      `[5:v]format=rgba[boardImg]`,
      `[bgBase][boardImg]overlay=x=${boardX}:y=${boardY}[bgWithBoard]`
    );
  }

  // Sequential Teacher -> Student entrance on the same screen: Teacher glides in (0..0.65s), Student joins (0.75..1.45s)
  const teacherSlideXExpr = `if(lt(t\\,0.65)\\,-w+(${charX}+w)*(1-pow(1-t/0.65\\,3))\\,${charX})`;

  filterParts.push(
    `[1:v]fps=${fps},format=rgba[charBox]`,
    `[bgWithBoard][charBox]overlay=x='${teacherSlideXExpr}':y='${charY}+2.5*sin(2*PI*1.9*t)':shortest=1[withChar1]`
  );

  let currentLabel = '[withChar1]';

  if (useTwoWay && secondaryCharacter) {
    const sPose = getSecondaryPoseForSection(scene.sectionType, scene.order);
    const secPath = resolvePublicAssetPath(getPoseAssetUrl(secondaryCharacter, sPose));
    const sAnchor = getPoseMouthAnchor(secondaryCharacter, sPose);
    const shouldMirrorRight = sPose === 'point' || sPose === 'run';
    const secSpriteResult = await ensureCharacterVisemeSprites({
      character: secondaryCharacter,
      characterImagePath: secPath,
      targetHeight: charTargetH,
      anchorOverride: sAnchor,
      mirror: shouldMirrorRight,
    });
    const secConcatPath = path.join(params.jobDir, `scene_${params.sceneIndex}_lipsync2.txt`);
    writeCharacterLipSyncConcatFile({
      concatFilePath: secConcatPath,
      sprites: secSpriteResult.sprites,
      visemes: secondaryVisemes,
      totalDurationSec: dur,
    });
    const secInputIdx = answerRevealSec !== null ? 7 : 6;
    inputArgs.push('-f', 'concat', '-safe', '0', '-i', secConcatPath);
    const sCenterX = Math.round(width * (project.aspectRatio === '9:16' ? 0.77 : 0.875));
    const secX = Math.min(width - secSpriteResult.width - 8, Math.round(sCenterX - secSpriteResult.width / 2));
    const secY = footY - secSpriteResult.height;
    const offRightX = width + 60;
    const studentSlideXExpr = `if(lt(t\\,0.75)\\,${offRightX}\\,if(lt(t\\,1.45)\\,${offRightX}-(${offRightX}-${secX})*(1-pow(1-(t-0.75)/0.70\\,3))\\,${secX}))`;
    filterParts.push(
      `[${secInputIdx}:v]fps=${fps},format=rgba[charBox2]`,
      `${currentLabel}[charBox2]overlay=x='${studentSlideXExpr}':y='${secY}+2.5*sin(2*PI*1.9*t+1.4)':shortest=1[withChar2]`
    );
    currentLabel = '[withChar2]';
  }

  if (project.watermarkEnabled) {
    filterParts.push(`[2:v]scale=${wmWidth}:-1,format=rgba,colorchannelmixer=aa=0.9[wm]`);
    filterParts.push(`${currentLabel}[wm]overlay=${wmCoords}[withWm]`);
    currentLabel = '[withWm]';
  }

  const headerFontSize = Math.max(15, Math.round(width * 0.016));
  const titleFontSize = Math.max(14, Math.round(width * 0.0145));
  const kwFontSize = Math.max(18, Math.round(width * 0.021));
  const subFontSize = Math.max(20, Math.round(width * 0.023));

  filterParts.push(
    `${currentLabel}` +
      `drawtext=fontfile=${FONT_BOLD}:textfile=${headerFile}:fontcolor=0xFFFFFF:fontsize=${headerFontSize}:x=24:y=${Math.round(headerH * 0.16)},` +
      `drawtext=fontfile=${FONT_REGULAR}:textfile=${titleFile}:fontcolor=0x5EEAD4:fontsize=${titleFontSize}:x=24:y=${Math.round(headerH * 0.56)},` +
      `drawtext=fontfile=${FONT_BOLD}:textfile=${keywordFile}:fontcolor=0xF47B32:fontsize=${kwFontSize}:x=32:y=${subBoxY + 18},` +
      `drawtext=fontfile=${FONT_BOLD}:textfile=${subFile}:fontcolor=0xFFFFFF:fontsize=${subFontSize}:line_spacing=8:x=32:y=${subBoxY + 52}[vout]`,
    `[3:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${dur},volume=1.55[voice]`,
    `[4:a]aresample=44100:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.03[bgm]`,
    `[voice][bgm]amix=inputs=2:duration=longest:normalize=0[aout]`
  );

  await execFileAsync('ffmpeg', [
    ...inputArgs,
    '-filter_complex', filterParts.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-r', String(fps),
    '-t', String(dur),
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    params.outPath,
  ]);
}

async function generateThreeThumbnails(params: {
  jobDir: string;
  project: VideoProject;
  character: CharacterProfile;
  logoPath: string;
}): Promise<string[]> {
  const poseList = ['point', 'wave', 'jump'] as const;
  const envPath = resolvePublicAssetPath(
    resolveEnvironmentUrl(params.project.scenes[0]?.environmentImage)
  );
  const emotionPath = resolvePublicAssetPath(getChikuEmotionAssetUrl('idea'));
  const topicFile = path.join(params.jobDir, 'thumb_topic.txt');
  fs.writeFileSync(topicFile, wrapSubtitleLines(params.project.topic || params.project.name, 24), 'utf8');

  const variants = [
    { bg: '0x071B4D', accent: '0x25B9E6', label: 'NATTON SKILLX JUNIOR' },
    { bg: '0x0B245C', accent: '0xF47B32', label: `AGE ${params.project.ageGroup} VISUAL LESSON` },
    { bg: '0x0F3725', accent: '0xFDE047', label: `${params.project.language.toUpperCase()} EXPLORER` },
  ];

  const outNames: string[] = [];
  for (let i = 0; i < variants.length; i++) {
    const v = variants[i];
    const charPath = resolvePublicAssetPath(getPoseAssetUrl(params.character, poseList[i]));
    const labelFile = path.join(params.jobDir, `thumb_lbl_${i}.txt`);
    fs.writeFileSync(labelFile, v.label, 'utf8');
    const outName = `thumb_${i}.jpg`;
    const outPath = path.join(params.jobDir, outName);

    const hasEmo = fs.existsSync(emotionPath);
    const filterParts = [
      `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,drawbox=x=0:y=0:w=1280:h=720:color=${v.bg}@0.64:t=fill[bg]`,
      `[1:v]format=rgba,scale=-1:540[char]`,
      `[2:v]scale=280:-1,format=rgba[logo]`,
      `[bg][char]overlay=x='810+(420-w)/2':y='700-h'[c1]`,
      `[c1][logo]overlay=60:48[c2]`,
    ];

    let labelIn = '[c2]';
    if (hasEmo) {
      filterParts.push(`[3:v]format=rgba,scale=88:88[emo]`);
      filterParts.push(`[c2][emo]overlay=1142:44[c3]`);
      labelIn = '[c3]';
    }

    filterParts.push(
      `${labelIn}drawbox=x=60:y=206:w=150:h=8:color=${v.accent}:t=fill,` +
        `drawtext=fontfile=${FONT_BOLD}:textfile=${labelFile}:fontcolor=${v.accent}:fontsize=24:x=60:y=238,` +
        `drawtext=fontfile=${FONT_BOLD}:textfile=${topicFile}:fontcolor=0xFFFFFF:fontsize=52:line_spacing=12:x=60:y=298[vout]`
    );

    const ffArgs = ['-y', '-i', envPath, '-i', charPath, '-i', params.logoPath];
    if (hasEmo) ffArgs.push('-i', emotionPath);
    ffArgs.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[vout]',
      '-frames:v', '1',
      outPath
    );

    await execFileAsync('ffmpeg', ffArgs);
    outNames.push(outName);
  }
  return outNames;
}

async function concatSegments(
  segmentPaths: string[],
  listPath: string,
  outMp4: string,
  coverThumbPath?: string
): Promise<void> {
  const concatLines = segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
  fs.writeFileSync(listPath, concatLines, 'utf8');

  const rawMp4 = coverThumbPath && fs.existsSync(coverThumbPath)
    ? `${outMp4}.raw.mp4`
    : outMp4;

  await execFileAsync('ffmpeg', [
    '-y',
    '-fflags', '+genpts',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath,
    '-c:v', 'copy',
    '-af', 'aresample=async=1:first_pts=0',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-movflags', '+faststart',
    rawMp4,
  ]);

  if (coverThumbPath && fs.existsSync(coverThumbPath)) {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', rawMp4,
      '-i', coverThumbPath,
      '-map', '0:v:0',
      '-map', '0:a:0',
      '-map', '1:v:0',
      '-c:v:0', 'copy',
      '-c:a:0', 'copy',
      '-c:v:1', 'copy',
      '-disposition:v:1', 'attached_pic',
      '-movflags', '+faststart',
      outMp4,
    ]);
    try {
      fs.unlinkSync(rawMp4);
    } catch {
      // Ignore temp cleanup
    }
  }
}

function readThumbnailDataUrls(jobDir: string, thumbNames: string[]): string[] {
  return thumbNames.map((name) => {
    const filePath = path.join(jobDir, name);
    const b64 = fs.readFileSync(filePath).toString('base64');
    return `data:image/jpeg;base64,${b64}`;
  });
}

async function executeRenderPipeline(job: InternalJobRecord): Promise<void> {
  const { project, character, brandSettings, jobDir } = job;
  const logoPath = resolvePublicAssetPath(NATTON_BRAND_LOGO_URL);
  const { width, height } = getDimensions(project.aspectRatio, project.resolution);
  const fps = Math.min(60, Math.max(24, project.fps || 24));
  const outMp4 = path.join(jobDir, 'final.mp4');

  const update = (status: PipelineStatus, progress: number, label: string) => {
    job.state.status = status;
    job.state.progress = progress;
    job.state.currentStepLabel = label;
    job.state.updatedAt = new Date().toISOString();
    if (status === 'Completed' || status === 'Failed') {
      persistJobsManifest();
      const proj = serverProjects.get(job.project.id);
      if (proj) {
        serverProjects.set(job.project.id, {
          ...proj,
          status,
          renderJobId: job.state.jobId,
          qualityReport: job.state.qualityReport || proj.qualityReport,
          updatedAt: job.state.updatedAt,
        });
        persistProjectsManifest();
      }
    }
  };

  try {
    update('Preparing', 8, 'Generating 3 NATTON SkillX Junior cover thumbnails & locked character assets');
    const thumbNames = await generateThreeThumbnails({
      jobDir,
      project,
      character,
      logoPath,
    });
    job.state.thumbnails = readThumbnailDataUrls(jobDir, thumbNames);

    const selectedIdx = Math.min(
      thumbNames.length - 1,
      Math.max(0, Number(project.selectedThumbnailIndex) || 0)
    );
    const selectedThumbPath = path.join(jobDir, thumbNames[selectedIdx]);
    const segmentPaths: string[] = [];

    if (project.introEnabled) {
      update('Generating Images', 14, 'Rendering NATTON SkillX Junior Brand Intro with Welcome Voice');
      const introPath = path.join(jobDir, '00_intro.mp4');
      await renderIntroSegment({
        outPath: introPath,
        jobDir,
        width,
        height,
        fps,
        projectTitle: project.name,
        language: project.language,
        voiceStyle: project.voiceStyle,
        ageGroup: project.ageGroup,
        logoPath,
        posterThumbPath: selectedThumbPath,
      });
      segmentPaths.push(introPath);
    }

    const total = project.scenes.length;
    for (let i = 0; i < total; i++) {
      while (job.paused && !job.cancelled) {
        update('Paused', job.state.progress, `Paused at Scene ${i + 1} of ${total}`);
        await new Promise((r) => setTimeout(r, 400));
      }
      if (job.cancelled) {
        update('Failed', job.state.progress, 'Render cancelled by user.');
        job.state.errorMessage = 'Render cancelled by user.';
        return;
      }

      const scene = project.scenes[i];
      const stagePct = 18 + Math.round(((i + 0.5) / Math.max(1, total)) * 62);
      const stepStatus: PipelineStatus =
        i === 0 ? 'Generating Animation' : i % 2 === 0 ? 'Generating Voice' : 'Generating Subtitles';
      update(stepStatus, stagePct, `Rendering Scene ${i + 1}/${total}: ${scene.title}`);
      scene.status = 'Rendering';

      const segPath = path.join(jobDir, `scene_${String(i + 1).padStart(3, '0')}.mp4`);
      await renderSceneSegment({
        outPath: segPath,
        jobDir,
        scene,
        sceneIndex: i,
        totalScenes: total,
        width,
        height,
        fps,
        project,
        character,
        secondaryCharacter: job.secondaryCharacter,
        logoPath,
      });
      scene.status = 'Completed';
      segmentPaths.push(segPath);
      job.state.completedScenes = i + 1;
    }

    if (project.outroEnabled) {
      update('Rendering', 84, 'Rendering NATTON SkillX Junior Brand Outro');
      const outroPath = path.join(jobDir, '99_outro.mp4');
      await renderOutroSegment({
        outPath: outroPath,
        jobDir,
        width,
        height,
        fps,
        brand: brandSettings,
        language: project.language,
        voiceStyle: project.voiceStyle,
        ageGroup: project.ageGroup,
        logoPath,
      });
      segmentPaths.push(outroPath);
    }

    job.segmentPaths = segmentPaths;

    update('Finalizing', 90, 'Embedding selected share thumbnail & synchronizing AAC audio track');
    await concatSegments(segmentPaths, path.join(jobDir, 'concat.txt'), outMp4, selectedThumbPath);

    const qc = await runQualityControlChecks({
      mp4Path: outMp4,
      project,
      character,
      scenes: project.scenes,
    });
    job.state.qualityReport = qc;
    const stats = fs.statSync(outMp4);
    job.state.fileSizeBytes = stats.size;
    job.state.mp4Url = `/api/jobs/${job.state.jobId}/video`;

    update('Completed', 100, 'MP4 video rendered with embedded share thumbnail & voiceover.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FFmpeg rendering error.';
    job.state.status = 'Failed';
    job.state.errorMessage = msg;
    job.state.currentStepLabel = 'Generation failed.';
    job.state.updatedAt = new Date().toISOString();
    persistJobsManifest();
  }
}

export function startRenderJob(params: {
  project: VideoProject;
  character: CharacterProfile;
  secondaryCharacter?: CharacterProfile;
  brandSettings?: BrandSettings;
  providerId?: string;
}): RenderJobState {
  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const jobDir = getConfinedJobDir(jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  const outputFileName = params.project.outputFileName || buildOutputFileName(params.project.name, params.project.episodeNumber);
  const now = new Date().toISOString();

  const state: RenderJobState = {
    jobId,
    projectId: params.project.id,
    projectName: params.project.name,
    status: 'Queued',
    progress: 2,
    currentStepLabel: 'Queued in NATTON Video Pipeline',
    totalScenes: params.project.scenes.length,
    completedScenes: 0,
    outputFileName,
    providerId: params.providerId || 'prov-local-ffmpeg',
    thumbnails: [],
    createdAt: now,
    updatedAt: now,
  };

  const record: InternalJobRecord = {
    state,
    project: JSON.parse(JSON.stringify(params.project)) as VideoProject,
    character: JSON.parse(JSON.stringify(params.character)) as CharacterProfile,
    secondaryCharacter: params.secondaryCharacter
      ? (JSON.parse(JSON.stringify(params.secondaryCharacter)) as CharacterProfile)
      : undefined,
    brandSettings: params.brandSettings || DEFAULT_BRAND_SETTINGS,
    jobDir,
    segmentPaths: [],
    paused: false,
    cancelled: false,
  };

  jobs.set(jobId, record);
  serverProjects.set(params.project.id, {
    ...params.project,
    renderJobId: jobId,
    status: 'Queued',
    updatedAt: now,
  });
  persistProjectsManifest();
  persistJobsManifest();
  void executeRenderPipeline(record);
  return state;
}

export async function regenerateSingleSceneInJob(
  jobId: string,
  sceneIndex: number,
  updatedScene?: Partial<SceneItem>
): Promise<RenderJobState> {
  const safeId = sanitizeJobId(jobId);
  const record = jobs.get(safeId);
  if (!record) {
    throw new Error('Render job not found on this server session.');
  }
  if (sceneIndex < 0 || sceneIndex >= record.project.scenes.length) {
    throw new Error('Scene index out of bounds.');
  }

  const targetScene = { ...record.project.scenes[sceneIndex], ...updatedScene };
  record.project.scenes[sceneIndex] = targetScene;

  record.state.status = 'Rendering';
  record.state.currentStepLabel = `Regenerating Scene ${sceneIndex + 1} only (preserving all other scenes)`;
  record.state.updatedAt = new Date().toISOString();

  const { width, height } = getDimensions(record.project.aspectRatio, record.project.resolution);
  const fps = Math.min(60, Math.max(24, record.project.fps || 24));
  const logoPath = resolvePublicAssetPath(NATTON_BRAND_LOGO_URL);
  const segPath = path.join(record.jobDir, `scene_${String(sceneIndex + 1).padStart(3, '0')}.mp4`);

  await renderSceneSegment({
    outPath: segPath,
    jobDir: record.jobDir,
    scene: targetScene,
    sceneIndex,
    totalScenes: record.project.scenes.length,
    width,
    height,
    fps,
    project: record.project,
    character: record.character,
    secondaryCharacter: record.secondaryCharacter,
    logoPath,
  });

  const outMp4 = path.join(record.jobDir, 'final.mp4');
  const selectedIdx = Math.min(2, Math.max(0, Number(record.project.selectedThumbnailIndex) || 0));
  const selectedThumbPath = path.join(record.jobDir, `thumb_${selectedIdx}.jpg`);
  await concatSegments(
    record.segmentPaths,
    path.join(record.jobDir, 'concat.txt'),
    outMp4,
    fs.existsSync(selectedThumbPath) ? selectedThumbPath : undefined
  );

  record.state.qualityReport = await runQualityControlChecks({
    mp4Path: outMp4,
    project: record.project,
    character: record.character,
    scenes: record.project.scenes,
  });
  record.state.fileSizeBytes = fs.statSync(outMp4).size;
  record.state.status = 'Completed';
  record.state.progress = 100;
  record.state.currentStepLabel = `Scene ${sceneIndex + 1} regenerated and re-stitched cleanly.`;
  record.state.updatedAt = new Date().toISOString();

  return record.state;
}

export async function updateJobCoverThumbnail(
  jobId: string,
  thumbnailIndex: number
): Promise<RenderJobState> {
  const safeId = sanitizeJobId(jobId);
  const record = jobs.get(safeId);
  if (!record) {
    throw new Error('Render job not found on this server session.');
  }
  const safeIdx = Math.min(2, Math.max(0, Math.round(Number(thumbnailIndex) || 0)));
  record.project.selectedThumbnailIndex = safeIdx;

  const selectedThumbPath = path.join(record.jobDir, `thumb_${safeIdx}.jpg`);
  const outMp4 = path.join(record.jobDir, 'final.mp4');
  if (!fs.existsSync(selectedThumbPath) || !fs.existsSync(outMp4)) {
    record.state.updatedAt = new Date().toISOString();
    return record.state;
  }

  if (record.project.introEnabled && record.segmentPaths.length > 0) {
    const { width, height } = getDimensions(record.project.aspectRatio, record.project.resolution);
    const fps = Math.min(60, Math.max(24, record.project.fps || 24));
    const logoPath = resolvePublicAssetPath(NATTON_BRAND_LOGO_URL);
    const introPath = path.join(record.jobDir, '00_intro.mp4');
    await renderIntroSegment({
      outPath: introPath,
      jobDir: record.jobDir,
      width,
      height,
      fps,
      projectTitle: record.project.name,
      language: record.project.language,
      voiceStyle: record.project.voiceStyle,
      ageGroup: record.project.ageGroup,
      logoPath,
      posterThumbPath: selectedThumbPath,
    });
    await concatSegments(
      record.segmentPaths,
      path.join(record.jobDir, 'concat.txt'),
      outMp4,
      selectedThumbPath
    );
  } else {
    const tempOut = `${outMp4}.cover.mp4`;
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', outMp4,
      '-i', selectedThumbPath,
      '-map', '0:v:0',
      '-map', '0:a:0',
      '-map', '1:v:0',
      '-c:v:0', 'copy',
      '-c:a:0', 'copy',
      '-c:v:1', 'copy',
      '-disposition:v:1', 'attached_pic',
      '-movflags', '+faststart',
      tempOut,
    ]);
    fs.renameSync(tempOut, outMp4);
  }

  record.state.fileSizeBytes = fs.statSync(outMp4).size;
  record.state.updatedAt = new Date().toISOString();
  record.state.currentStepLabel = `Share thumbnail Option ${safeIdx + 1} embedded into MP4.`;
  persistJobsManifest();
  return record.state;
}

export function controlRenderJob(jobId: string, action: 'pause' | 'resume' | 'cancel' | 'retry'): RenderJobState {
  const safeId = sanitizeJobId(jobId);
  const record = jobs.get(safeId);
  if (!record) throw new Error('Render job not found.');

  if (action === 'pause') {
    record.paused = true;
    record.state.status = 'Paused';
  } else if (action === 'resume') {
    record.paused = false;
    record.state.status = 'Rendering';
  } else if (action === 'cancel') {
    record.cancelled = true;
    record.paused = false;
    record.state.status = 'Failed';
    record.state.errorMessage = 'Cancelled by user.';
  } else if (action === 'retry') {
    record.cancelled = false;
    record.paused = false;
    record.state.errorMessage = undefined;
    record.state.completedScenes = 0;
    void executeRenderPipeline(record);
  }
  record.state.updatedAt = new Date().toISOString();
  return record.state;
}

export function getRenderJob(jobId: string): RenderJobState | null {
  const safeId = sanitizeJobId(jobId);
  return jobs.get(safeId)?.state || null;
}

export function listRenderJobs(): RenderJobState[] {
  return Array.from(jobs.values())
    .map((r) => r.state)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listServerProjects(): VideoProject[] {
  return Array.from(serverProjects.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

export function saveServerProject(project: VideoProject): VideoProject {
  if (!project || typeof project.id !== 'string') {
    throw new Error('Invalid project payload.');
  }
  const cleanId = project.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const stored: VideoProject = {
    ...project,
    id: cleanId || project.id,
    updatedAt: project.updatedAt || new Date().toISOString(),
  };
  serverProjects.set(stored.id, stored);
  persistProjectsManifest();
  return stored;
}

export function deleteServerProject(projectId: string): void {
  const cleanId = projectId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  serverProjects.delete(cleanId);
  persistProjectsManifest();
  for (const [jid, rec] of jobs.entries()) {
    if (rec.project.id === cleanId) {
      rec.cancelled = true;
      jobs.delete(jid);
      try {
        fs.rmSync(rec.jobDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  }
  persistJobsManifest();
}

export function listHomeworkPacks(): HomeworkPack[] {
  return Array.from(serverHomeworkBank.values()).sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
  );
}

export function saveHomeworkPack(pack: HomeworkPack): HomeworkPack {
  if (!pack || typeof pack.id !== 'string' || !Array.isArray(pack.items)) {
    throw new Error('Invalid homework pack payload.');
  }
  const cleanId = pack.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `hw_${Date.now()}`;
  const stored: HomeworkPack = {
    ...pack,
    id: cleanId,
    updatedAt: pack.updatedAt || new Date().toISOString(),
  };
  serverHomeworkBank.set(stored.id, stored);
  persistHomeworkManifest();
  return stored;
}

export function updateHomeworkPack(
  homeworkId: string,
  patch: Partial<Pick<HomeworkPack, 'completedForNextDay'>>
): HomeworkPack | null {
  const cleanId = homeworkId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const existing = serverHomeworkBank.get(cleanId);
  if (!existing) return null;
  const updated: HomeworkPack = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  serverHomeworkBank.set(cleanId, updated);
  persistHomeworkManifest();
  return updated;
}

export function deleteHomeworkPack(homeworkId: string): void {
  const cleanId = homeworkId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  serverHomeworkBank.delete(cleanId);
  persistHomeworkManifest();
}

