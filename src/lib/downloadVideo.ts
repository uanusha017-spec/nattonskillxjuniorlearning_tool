export function ensureMp4FileName(rawName: string | undefined): string {
  const base = (rawName || 'NATTON_SkillX_Junior_Video')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const withoutExt = base.replace(/\.(mp4|webm|mov|avi|mkv)$/i, '') || 'NATTON_SkillX_Junior_Video';
  return `${withoutExt}.mp4`;
}

export async function downloadVideoMp4(mp4Url: string, outputFileName?: string): Promise<void> {
  const safeFileName = ensureMp4FileName(outputFileName);
  const url = mp4Url.startsWith('blob:')
    ? mp4Url
    : mp4Url.includes('?')
      ? `${mp4Url}&download=1`
      : `${mp4Url}?download=1`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Video MP4 is not ready yet. Please render or wait a moment.');
  }
  const buffer = await response.arrayBuffer();
  const mp4Blob = new Blob([buffer], { type: 'video/mp4' });
  const blobUrl = URL.createObjectURL(mp4Blob);
  try {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeFileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }
}
