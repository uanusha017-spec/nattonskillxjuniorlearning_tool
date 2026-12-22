export function ensureMp4FileName(rawName: string | undefined): string {
  const base = (rawName || 'NATTON_SkillX_Junior_Video')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const withoutExt = base.replace(/\.(mp4|webm|mov|avi|mkv)$/i, '') || 'NATTON_SkillX_Junior_Video';
  return `${withoutExt}.mp4`;
}

export function isIsoMp4Buffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new Uint8Array(buffer, 0, 12);
  return (
    view[4] === 0x66 && // f
    view[5] === 0x74 && // t
    view[6] === 0x79 && // y
    view[7] === 0x70 // p
  );
}

export async function remuxVideoBlobToMp4(
  sourceBlob: Blob,
  outputFileName?: string
): Promise<Blob | null> {
  if (!sourceBlob || sourceBlob.size < 64) return null;
  try {
    const buf = await sourceBlob.arrayBuffer();
    if (isIsoMp4Buffer(buf)) {
      return new Blob([buf], { type: 'video/mp4' });
    }
    const safeFileName = ensureMp4FileName(outputFileName);
    const res = await fetch(`/api/video/remux-mp4?filename=${encodeURIComponent(safeFileName)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      body: buf,
    });
    if (!res.ok) return null;
    const outBuf = await res.arrayBuffer();
    if (!isIsoMp4Buffer(outBuf)) return null;
    return new Blob([outBuf], { type: 'video/mp4' });
  } catch {
    return null;
  }
}

function buildDownloadRequestUrl(mp4Url: string): string {
  if (mp4Url.startsWith('blob:') || mp4Url.startsWith('data:')) {
    return mp4Url;
  }
  return mp4Url.includes('?') ? `${mp4Url}&download=1` : `${mp4Url}?download=1`;
}

async function fetchVerifiedMp4Blob(mp4Url: string, safeFileName: string): Promise<Blob> {
  if (!mp4Url) {
    throw new Error('Video MP4 is not ready yet. Please render or wait a moment.');
  }

  const url = buildDownloadRequestUrl(mp4Url);
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store' });
  } catch {
    if (mp4Url.startsWith('blob:')) {
      throw new Error('This browser MP4 copy expired. Click Prepare & Download MP4 to re-save it.');
    }
    throw new Error('Network error while fetching the MP4 video.');
  }

  if (!response.ok) {
    const ct = response.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const errJson = (await response.json().catch(() => ({}))) as { error?: string };
      if (errJson.error) {
        throw new Error(errJson.error);
      }
    }
    throw new Error('Video MP4 file was not found on server. Please click Save MP4 or Render Complete MP4.');
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('text/html')) {
    throw new Error('Video MP4 is not ready yet. Please render the video first.');
  }

  const buffer = await response.arrayBuffer();
  if (!buffer || buffer.byteLength < 64) {
    throw new Error('Rendered MP4 file is empty. Please re-render the video.');
  }

  if (isIsoMp4Buffer(buffer)) {
    return new Blob([buffer], { type: 'video/mp4' });
  }

  // Older browser-recorded WebM blobs: convert cleanly via server FFmpeg into real H.264/AAC MP4
  const remuxed = await remuxVideoBlobToMp4(
    new Blob([buffer], { type: contentType || 'video/webm' }),
    safeFileName
  );
  if (remuxed) {
    return remuxed;
  }

  throw new Error(
    'This video was saved in a non-MP4 browser stream. Click Save MP4 or Render Complete MP4 to export a compatible MP4.'
  );
}

function triggerAnchorDownload(href: string, fileName: string, shouldRevokeAfter: boolean): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch {
      // Ignore already removed
    }
  }, 250);

  if (shouldRevokeAfter) {
    // Keep the object URL alive long enough for large MP4s and mobile download managers
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(href);
      } catch {
        // Ignore revoke error
      }
    }, 60_000);
  }
}

export async function downloadVideoMp4(mp4Url: string, outputFileName?: string): Promise<void> {
  const safeFileName = ensureMp4FileName(outputFileName);
  const requestUrl = buildDownloadRequestUrl(mp4Url);

  try {
    const mp4Blob = await fetchVerifiedMp4Blob(mp4Url, safeFileName);
    const blobUrl = URL.createObjectURL(mp4Blob);
    triggerAnchorDownload(blobUrl, safeFileName, true);
  } catch (err) {
    // If a direct server MP4 route is verified via HEAD but blob buffering hits memory pressure, trigger direct attachment download
    if (!mp4Url.startsWith('blob:') && !mp4Url.startsWith('data:')) {
      const headRes = await fetch(mp4Url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
      if (headRes?.ok) {
        triggerAnchorDownload(requestUrl, safeFileName, false);
        return;
      }
    }
    throw err;
  }
}

export async function shareVideoMp4(
  mp4Url: string,
  outputFileName?: string,
  title?: string
): Promise<'shared' | 'downloaded'> {
  const safeFileName = ensureMp4FileName(outputFileName);
  const mp4Blob = await fetchVerifiedMp4Blob(mp4Url, safeFileName);
  const file = new File([mp4Blob], safeFileName, { type: 'video/mp4' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: title || 'NATTON SkillX Junior Educational Video',
      text: `${title || 'NATTON SkillX Junior'} — Learn. Explore. Create. Innovate.`,
      files: [file],
    });
    return 'shared';
  }

  const blobUrl = URL.createObjectURL(mp4Blob);
  triggerAnchorDownload(blobUrl, safeFileName, true);
  return 'downloaded';
}
