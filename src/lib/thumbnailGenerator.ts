import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import type { CharacterProfile, VideoProject } from '../types/studio.ts';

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
  project: VideoProject;
  variantIndex: number;
}): void {
  const { canvas, envImg, charImg, logoImg, project, variantIndex } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const variants = [
    { bg: 'rgba(7,27,77,0.78)', accent: '#25B9E6', label: 'NATTON SKILLX JUNIOR' },
    { bg: 'rgba(11,36,92,0.78)', accent: '#F47B32', label: `AGE ${project.ageGroup} EDITION` },
    { bg: 'rgba(17,46,110,0.78)', accent: '#20C5D8', label: `${project.language.toUpperCase()} LESSON` },
  ];
  const v = variants[variantIndex % variants.length];

  ctx.fillStyle = '#071B4D';
  ctx.fillRect(0, 0, 1280, 720);
  if (envImg) {
    ctx.drawImage(envImg, 0, 0, 1280, 720);
  }
  ctx.fillStyle = v.bg;
  ctx.fillRect(0, 0, 1280, 720);

  if (logoImg) {
    const lw = 300;
    const lh = (logoImg.height / Math.max(1, logoImg.width)) * lw;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(54, 44, lw + 24, lh + 20);
    ctx.drawImage(logoImg, 66, 54, lw, lh);
  }

  if (charImg) {
    ctx.fillStyle = v.accent;
    ctx.fillRect(814, 159, 402, 402);
    ctx.drawImage(charImg, 820, 165, 390, 390);
  }

  ctx.fillStyle = v.accent;
  ctx.fillRect(64, 224, 140, 8);
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(v.label, 64, 272);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 52px "Plus Jakarta Sans", sans-serif';
  const lines = wrapLines(ctx, project.topic || project.name, 680);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 64, 348 + idx * 64);
  });
}

export async function generateSingleThumbnailDataUrl(
  project: VideoProject,
  character: CharacterProfile,
  variantIndex = 0
): Promise<string> {
  const [logoImg, charImg, envImg] = await Promise.all([
    loadImg(NATTON_BRAND_LOGO_URL),
    loadImg(character.referenceImage),
    loadImg(project.scenes[0]?.environmentImage || ''),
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
  const [logoImg, charImg, envImg] = await Promise.all([
    loadImg(NATTON_BRAND_LOGO_URL),
    loadImg(character.referenceImage),
    loadImg(project.scenes[0]?.environmentImage || ''),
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
      charImg,
      logoImg,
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
