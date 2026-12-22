import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import type { CharacterProfile, VideoProject } from '../types/studio.ts';
import {
  deriveChalkboardSlide,
  getChikuEmotionAssetUrl,
  getPoseAssetUrl,
  resolveEnvironmentUrl,
} from './mascotHelper.ts';

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function drawThumbnailVariantOnCanvas(params: {
  canvas: HTMLCanvasElement;
  envImg: HTMLImageElement | null;
  charImg: HTMLImageElement | null;
  logoImg: HTMLImageElement | null;
  emotionImg?: HTMLImageElement | null;
  project: VideoProject;
  variantIndex: number;
}): void {
  const { canvas, envImg, charImg, logoImg, emotionImg, project, variantIndex } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const variants = [
    { scrim: '#071B4D', accent: '#25B9E6', chalkAccent: '#FDE047', label: 'NATTON SKILLX JUNIOR' },
    { scrim: '#0B245C', accent: '#F47B32', chalkAccent: '#5EEAD4', label: `AGE ${project.ageGroup} VISUAL LESSON` },
    { scrim: '#0F3725', accent: '#FDE047', chalkAccent: '#38BDF8', label: `${project.language.toUpperCase()} EXPLORER` },
  ];
  const v = variants[variantIndex % variants.length];

  ctx.fillStyle = '#071B4D';
  ctx.fillRect(0, 0, 1280, 720);
  if (envImg) {
    ctx.drawImage(envImg, 0, 0, 1280, 720);
  }

  // Left-weighted gradient overlay keeps chalkboard/classroom bright on right & crisp typography on left
  const grad = ctx.createLinearGradient(0, 0, 1280, 0);
  grad.addColorStop(0, `${v.scrim}EB`);
  grad.addColorStop(0.58, `${v.scrim}C4`);
  grad.addColorStop(1, `${v.scrim}59`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  if (logoImg) {
    const lw = 276;
    const lh = (logoImg.height / Math.max(1, logoImg.width)) * lw;
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fillRect(54, 44, lw + 24, lh + 18);
    ctx.drawImage(logoImg, 66, 53, lw, lh);
  }

  // Transparent full-figure mascot cutout (strict aspect-ratio preservation, zero border box!)
  if (charImg && charImg.width > 0 && charImg.height > 0) {
    const targetH = 540;
    const aspect = charImg.width / charImg.height;
    const drawW = Math.min(480, Math.round(targetH * aspect));
    const drawH = Math.round(drawW / aspect);
    const charX = Math.round(1030 - drawW / 2);
    const charY = Math.round(700 - drawH);

    // Subtle soft aura behind character so cutout pops cleanly over the classroom
    const aura = ctx.createRadialGradient(
      charX + drawW / 2,
      charY + drawH * 0.48,
      30,
      charX + drawW / 2,
      charY + drawH * 0.48,
      drawH * 0.52
    );
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.36)');
    aura.addColorStop(0.6, 'rgba(37, 185, 230, 0.16)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(charX + drawW / 2, charY + drawH * 0.48, drawH * 0.52, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(charImg, charX, charY, drawW, drawH);
  }

  if (emotionImg && emotionImg.width > 0) {
    ctx.drawImage(emotionImg, 1140, 44, 92, 92);
  }

  ctx.fillStyle = v.accent;
  ctx.fillRect(60, 206, 150, 8);
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(v.label, 60, 252);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 54px "Plus Jakarta Sans", sans-serif';
  const lines = wrapLines(ctx, project.topic || project.name, 710);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 60, 326 + idx * 66);
  });

  // Mini BYJU'S chalkboard step strip along lower-left
  const firstScene = project.scenes[0];
  if (firstScene) {
    const slide = deriveChalkboardSlide(firstScene, project.topic || project.name);
    ctx.fillStyle = 'rgba(27, 81, 57, 0.94)';
    ctx.fillRect(60, 560, 700, 108);
    ctx.strokeStyle = '#C97B36';
    ctx.lineWidth = 4;
    ctx.strokeRect(60, 560, 700, 108);

    ctx.fillStyle = v.chalkAccent;
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(slide.headerTag, 84, 594);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 22px "DM Sans", sans-serif';
    ctx.fillText(slide.takeawayLine.slice(0, 48), 84, 636);
  }
}

export async function generateSingleThumbnailDataUrl(
  project: VideoProject,
  character: CharacterProfile,
  variantIndex = 0
): Promise<string> {
  const poseSrc = getPoseAssetUrl(character, variantIndex === 1 ? 'wave' : 'point');
  const [logoImg, charImg, envImg, emotionImg] = await Promise.all([
    loadImg(NATTON_BRAND_LOGO_URL),
    loadImg(poseSrc).then((img) => img || loadImg(character.referenceImage)),
    loadImg(resolveEnvironmentUrl(project.scenes[0]?.environmentImage)),
    loadImg(getChikuEmotionAssetUrl(variantIndex === 1 ? 'idea' : 'happy')),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(0.5, 0.5);
    drawThumbnailVariantOnCanvas({
      canvas,
      envImg,
      charImg,
      logoImg,
      emotionImg,
      project,
      variantIndex: Math.max(0, Math.min(2, Number(variantIndex) || 0)),
    });
    ctx.restore();
  }
  return canvas.toDataURL('image/jpeg', 0.84);
}

export async function generateClientThumbnailSet(
  project: VideoProject,
  character: CharacterProfile
): Promise<{ dataUrls: string[]; canvases: HTMLCanvasElement[] }> {
  const poseUrls = [
    getPoseAssetUrl(character, 'point'),
    getPoseAssetUrl(character, 'wave'),
    getPoseAssetUrl(character, 'jump'),
  ];
  const [logoImg, envImg, emotionImg, ...poseImgs] = await Promise.all([
    loadImg(NATTON_BRAND_LOGO_URL),
    loadImg(resolveEnvironmentUrl(project.scenes[0]?.environmentImage)),
    loadImg(getChikuEmotionAssetUrl('idea')),
    ...poseUrls.map((u) => loadImg(u).then((img) => img || loadImg(character.referenceImage))),
  ]);

  const canvases: HTMLCanvasElement[] = [];
  const dataUrls: string[] = [];

  for (let i = 0; i < 3; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    drawThumbnailVariantOnCanvas({
      canvas,
      envImg,
      charImg: poseImgs[i] || poseImgs[0] || null,
      logoImg,
      emotionImg,
      project,
      variantIndex: i,
    });
    canvases.push(canvas);
    dataUrls.push(canvas.toDataURL('image/jpeg', 0.88));
  }

  return { dataUrls, canvases };
}

export async function downloadThumbnailJpg(thumbUrl: string, projectName: string, optionIdx: number): Promise<void> {
  const safeBase = (projectName || 'NATTON_Junior_Thumbnail')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const fileName = `${safeBase}_Thumbnail_Option_${optionIdx + 1}.jpg`;
  const resp = await fetch(thumbUrl);
  const blob = await resp.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  }
}
