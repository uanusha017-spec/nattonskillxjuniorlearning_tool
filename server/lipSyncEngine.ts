import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getPoseMouthAnchor } from '../src/lib/mascotHelper.ts';
import type {
  CharacterProfile,
  MouthAnchor,
  VisemeEvent,
  VisemeState,
} from '../src/types/studio.ts';

const execFileAsync = promisify(execFile);

const VISEME_CACHE_DIR = path.resolve('/tmp/natton_visemes');
fs.mkdirSync(VISEME_CACHE_DIR, { recursive: true });

const ALL_VISEMES: VisemeState[] = ['smile', 'closed', 'mid_e', 'round_o', 'wide_ah'];

async function getPngDimensions(pngPath: string): Promise<{ width: number; height: number }> {
  const { stdout } = await execFileAsync('identify', ['-format', '%w %h', pngPath]);
  const parts = stdout.trim().split(/\s+/).map(Number);
  return {
    width: Math.max(2, parts[0] || 200),
    height: Math.max(2, parts[1] || 200),
  };
}

async function renderMouthPatchPng(params: {
  outPng: string;
  viseme: VisemeState;
  anchor: MouthAnchor;
  mouthW: number;
  mouthH: number;
}): Promise<void> {
  const { anchor, viseme, mouthW, mouthH, outPng } = params;
  const maskPng = outPng.replace(/\.png$/, '_mask.png');

  // 1. Soft feathered skin/visor base oval patch (160x96 canvas)
  await execFileAsync('convert', [
    '-size', '160x96',
    'xc:none',
    '-fill', anchor.skinColor,
    '-draw', 'ellipse 80,48 64,34 0,360',
    '-blur', '0x8',
    maskPng,
  ]);

  // 2. Draw expressive viseme mouth shape on top using native ImageMagick draw primitives
  const drawArgs: string[] = [maskPng];

  if (anchor.style === 'robot') {
    if (viseme === 'closed') {
      drawArgs.push(
        '-stroke', anchor.lipColor, '-strokewidth', '8', '-fill', 'none',
        '-draw', 'line 42,48 118,48'
      );
    } else if (viseme === 'round_o') {
      drawArgs.push(
        '-fill', '#031130', '-stroke', anchor.lipColor, '-strokewidth', '7',
        '-draw', 'ellipse 80,48 20,20 0,360'
      );
    } else if (viseme === 'mid_e') {
      drawArgs.push(
        '-fill', anchor.lipColor, '-stroke', 'none',
        '-draw', 'roundrectangle 38,38 122,62 12,12'
      );
    } else {
      // wide_ah
      drawArgs.push(
        '-fill', anchor.lipColor, '-stroke', 'none',
        '-draw', 'ellipse 80,50 42,22 0,360'
      );
    }
  } else {
    // Human cartoon mouth shapes
    if (viseme === 'closed') {
      drawArgs.push(
        '-fill', 'none', '-stroke', anchor.lipColor, '-strokewidth', '6',
        '-draw', 'line 46,49 114,49',
        '-stroke', '#6A241E', '-strokewidth', '3',
        '-draw', 'line 44,48 116,48'
      );
    } else if (viseme === 'round_o') {
      drawArgs.push(
        '-fill', '#4B1514', '-stroke', anchor.lipColor, '-strokewidth', '5',
        '-draw', 'ellipse 80,50 18,18 0,360',
        '-stroke', 'none', '-fill', '#D9726F',
        '-draw', 'ellipse 80,58 9,5 0,360'
      );
    } else if (viseme === 'mid_e') {
      drawArgs.push(
        '-fill', '#521816', '-stroke', anchor.lipColor, '-strokewidth', '4',
        '-draw', 'ellipse 80,51 38,14 0,360',
        '-stroke', 'none', '-fill', '#FFFFFF',
        '-draw', 'roundrectangle 48,41 112,49 4,4'
      );
    } else {
      // wide_ah
      drawArgs.push(
        '-fill', '#491312', '-stroke', anchor.lipColor, '-strokewidth', '5',
        '-draw', 'ellipse 80,53 40,21 0,360',
        '-stroke', 'none', '-fill', '#FFFFFF',
        '-draw', 'roundrectangle 47,38 113,47 4,4',
        '-fill', '#D9726F',
        '-draw', 'ellipse 80,64 20,7 0,360'
      );
    }
  }

  drawArgs.push('-resize', `${mouthW}x${mouthH}!`, outPng);
  await execFileAsync('convert', drawArgs);
  if (fs.existsSync(maskPng)) fs.unlinkSync(maskPng);
}

export async function ensureCharacterVisemeSprites(params: {
  character: CharacterProfile;
  characterImagePath: string;
  targetHeight: number;
  anchorOverride?: MouthAnchor;
  mirror?: boolean;
}): Promise<{
  sprites: Record<VisemeState, string>;
  width: number;
  height: number;
}> {
  const anchor = params.anchorOverride || getPoseMouthAnchor(params.character, 'stand');
  const evenH = params.targetHeight % 2 === 0 ? params.targetHeight : params.targetHeight + 1;
  const mirror = Boolean(params.mirror);

  const cacheKey = crypto
    .createHash('sha1')
    .update(
      JSON.stringify({
        v: 5,
        id: params.character.id,
        img: params.characterImagePath,
        h: evenH,
        mirror,
        anchor,
      })
    )
    .digest('hex')
    .slice(0, 14);

  const dir = path.join(VISEME_CACHE_DIR, cacheKey);
  fs.mkdirSync(dir, { recursive: true });

  const basePng = path.join(dir, 'base_scaled.png');
  if (!fs.existsSync(basePng)) {
    const tmpScaled = path.join(dir, 'base_tmp.png');
    await execFileAsync('convert', [
      params.characterImagePath,
      '-background', 'none',
      '-resize', `x${evenH}`,
      'PNG32:' + tmpScaled,
    ]);
    const dims = await getPngDimensions(tmpScaled);
    const evenW = dims.width % 2 === 0 ? dims.width : dims.width + 1;
    await execFileAsync('convert', [
      tmpScaled,
      '-background', 'none',
      '-gravity', 'south',
      '-extent', `${evenW}x${evenH}`,
      'PNG32:' + basePng,
    ]);
    if (fs.existsSync(tmpScaled)) fs.unlinkSync(tmpScaled);
  }

  const finalDims = await getPngDimensions(basePng);
  const spriteW = finalDims.width;
  const spriteH = finalDims.height;

  const result = {} as Record<VisemeState, string>;
  const mouthW = Math.max(18, Math.round(spriteW * anchor.wRatio));
  const mouthH = Math.max(12, Math.round(spriteH * anchor.hRatio));
  const mouthLeft = Math.max(0, Math.round(spriteW * anchor.xRatio - mouthW / 2));
  const mouthTop = Math.max(0, Math.round(spriteH * anchor.yRatio - mouthH / 2));

  for (const viseme of ALL_VISEMES) {
    const outPng = path.join(dir, `char_${viseme}.png`);
    result[viseme] = outPng;
    if (fs.existsSync(outPng)) continue;

    if (viseme === 'smile') {
      const args = [basePng];
      if (mirror) args.push('-flop');
      args.push('PNG32:' + outPng);
      await execFileAsync('convert', args);
      continue;
    }

    const mouthPng = path.join(dir, `mouth_${viseme}.png`);
    await renderMouthPatchPng({
      outPng: mouthPng,
      viseme,
      anchor,
      mouthW,
      mouthH,
    });

    const args = [
      basePng,
      '-gravity', 'northwest',
      mouthPng,
      '-geometry', `+${mouthLeft}+${mouthTop}`,
      '-compose', 'Over',
      '-composite',
    ];
    if (mirror) args.push('-flop');
    args.push('PNG32:' + outPng);

    await execFileAsync('convert', args);
  }

  return { sprites: result, width: spriteW, height: spriteH };
}

export function writeCharacterLipSyncConcatFile(params: {
  concatFilePath: string;
  sprites: Record<VisemeState, string>;
  visemes: VisemeEvent[];
  totalDurationSec: number;
}): void {
  const lines: string[] = [];
  let accumulated = 0;

  const events =
    params.visemes.length > 0
      ? params.visemes
      : [{ startSec: 0, endSec: params.totalDurationSec, viseme: 'smile' as VisemeState }];

  for (const ev of events) {
    const dur = Math.max(0.04, ev.endSec - ev.startSec);
    if (accumulated + dur > params.totalDurationSec + 0.05) {
      const rem = Math.max(0.04, params.totalDurationSec - accumulated);
      const spritePath = params.sprites[ev.viseme] || params.sprites.smile;
      lines.push(`file '${spritePath.replace(/'/g, "'\\''")}'`);
      lines.push(`duration ${rem.toFixed(3)}`);
      accumulated += rem;
      break;
    }
    const spritePath = params.sprites[ev.viseme] || params.sprites.smile;
    lines.push(`file '${spritePath.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${dur.toFixed(3)}`);
    accumulated += dur;
  }

  if (accumulated < params.totalDurationSec) {
    const rem = params.totalDurationSec - accumulated;
    lines.push(`file '${params.sprites.smile.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${rem.toFixed(3)}`);
  }

  lines.push(`file '${params.sprites.smile.replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(params.concatFilePath, lines.join('\n'), 'utf8');
}
