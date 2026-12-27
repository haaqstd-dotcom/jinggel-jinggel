import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Media } from '@capacitor-community/media';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { AspectRatio } from '../types';

export interface MediaSupportInfo {
  mediaRecorder: boolean;
  mp4: boolean;
  webm: boolean;
  preferredVideoMime: string | null;
  preferredVideoLabel: string;
}

export function detectMediaSupport(): MediaSupportInfo {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return {
      mediaRecorder: false,
      mp4: false,
      webm: false,
      preferredVideoMime: null,
      preferredVideoLabel: 'Tidak didukung',
    };
  }

  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];

  const supportedMp4 = mp4Candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? null;
  const supportedWebm = webmCandidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? null;

  return {
    mediaRecorder: true,
    mp4: Boolean(supportedMp4),
    webm: Boolean(supportedWebm),
    preferredVideoMime: supportedMp4 ?? supportedWebm,
    preferredVideoLabel: supportedMp4 ? 'MP4' : supportedWebm ? 'WebM (fallback)' : 'Tidak didukung',
  };
}

export function computeExportDimensions(
  srcWidth: number,
  srcHeight: number,
  aspect: AspectRatio,
  qualityPercent: number
): { width: number; height: number } {
  const maxSide = Math.round(480 + (Math.min(100, Math.max(10, qualityPercent)) / 100) * 720);

  if (aspect === 'original') {
    const scale = maxSide / Math.max(srcWidth, srcHeight);
    return {
      width: ensureEven(Math.round(srcWidth * Math.min(1.5, scale))),
      height: ensureEven(Math.round(srcHeight * Math.min(1.5, scale))),
    };
  }

  const ratioMap: Record<Exclude<AspectRatio, 'original'>, number> = {
    '1:1': 1,
    '4:5': 4 / 5,
    '16:9': 16 / 9,
    '9:16': 9 / 16,
  };
  const ratio = ratioMap[aspect];
  if (ratio >= 1) {
    return {
      width: ensureEven(maxSide),
      height: ensureEven(Math.round(maxSide / ratio)),
    };
  }
  return {
    width: ensureEven(Math.round(maxSide * ratio)),
    height: ensureEven(maxSide),
  };
}

function ensureEven(n: number): number {
  const v = Math.max(64, n);
  return v % 2 === 0 ? v : v + 1;
}

/**
 * Draws a source canvas centered inside a target aspect-ratio frame with a soft
 * matching pastel backdrop if padding is needed.
 */
export function fitCanvasIntoFrame(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  backdrop = '#fdf2f8'
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = targetWidth;
  out.height = targetHeight;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // Soft pastel gradient backdrop matching the brand
  const grad = ctx.createLinearGradient(0, 0, targetWidth, targetHeight);
  grad.addColorStop(0, '#fff5fa');
  grad.addColorStop(0.5, backdrop);
  grad.addColorStop(1, '#ede9fe');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const scale = Math.min(targetWidth / source.width, targetHeight / source.height);
  const drawW = source.width * scale;
  const drawH = source.height * scale;
  const offsetX = (targetWidth - drawW) / 2;
  const offsetY = (targetHeight - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);

  return out;
}

export async function triggerBlobDownload(blob: Blob, filename: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await saveToGallery(blob, filename);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportCanvasAsPng(
  sourceCanvas: HTMLCanvasElement,
  aspect: AspectRatio,
  qualityPercent: number,
  filename = 'jinggel-jinggel.png'
): Promise<void> {
  const { width, height } = computeExportDimensions(
    sourceCanvas.width,
    sourceCanvas.height,
    aspect,
    qualityPercent
  );
  const framed = fitCanvasIntoFrame(sourceCanvas, width, height);
  const blob = await new Promise<Blob | null>((resolve) =>
    framed.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('Gagal membuat file PNG.');
  }
  await triggerBlobDownload(blob, filename);
}

/**
 * Encodes an array of canvases into an animated looping GIF 100% locally in the browser
 * using `gifenc`. Reports progress (0..100) via `onProgress`.
 */
export async function encodeFramesToGif(
  frames: HTMLCanvasElement[],
  options: {
    aspect: AspectRatio;
    qualityPercent: number;
    fps: number;
    onProgress?: (percent: number) => void;
  }
): Promise<Blob> {
  if (frames.length === 0) {
    throw new Error('Belum ada frame animasi untuk diubah menjadi GIF.');
  }

  // Keep GIF dimensions snappy & lightweight for sharing
  const gifMaxQuality = Math.min(options.qualityPercent, 72);
  const first = frames[0];
  const rawDim = computeExportDimensions(first.width, first.height, options.aspect, gifMaxQuality);
  const capScale = Math.min(1, 560 / Math.max(rawDim.width, rawDim.height));
  const width = ensureEven(Math.round(rawDim.width * capScale));
  const height = ensureEven(Math.round(rawDim.height * capScale));

  const gif = GIFEncoder();
  const delayMs = Math.round(1000 / Math.max(6, Math.min(24, options.fps)));
  const maxColors = options.qualityPercent >= 75 ? 256 : options.qualityPercent >= 45 ? 128 : 64;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    throw new Error('Canvas context tidak tersedia untuk encoding GIF.');
  }

  for (let i = 0; i < frames.length; i++) {
    const framed = fitCanvasIntoFrame(frames[i], width, height);
    workCtx.clearRect(0, 0, width, height);
    workCtx.drawImage(framed, 0, 0);
    const { data } = workCtx.getImageData(0, 0, width, height);

    const palette = quantize(data, maxColors);
    const index = applyPalette(data, palette);

    gif.writeFrame(index, width, height, {
      palette,
      delay: delayMs,
      repeat: 0, // loop forever
    });

    options.onProgress?.(Math.round(((i + 1) / frames.length) * 100));

    // Yield back to UI thread every 2 frames so progress bar animates smoothly
    if (i % 2 === 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  gif.finish();
  const bytes = gif.bytes();
  // Create a clean ArrayBuffer copy to satisfy strict TypeScript BlobPart types
  const buffer = bytes.slice().buffer;
  return new Blob([buffer], { type: 'image/gif' });
}

/**
 * Fallback helper to download key frames as numbered PNG files when GIF/video isn't desired.
 */
export async function exportPngSequence(
  frames: HTMLCanvasElement[],
  aspect: AspectRatio,
  qualityPercent: number,
  onProgress?: (percent: number) => void
): Promise<number> {
  const step = Math.max(1, Math.ceil(frames.length / 8));
  const selected = frames.filter((_, idx) => idx % step === 0).slice(0, 8);
  for (let i = 0; i < selected.length; i++) {
    await exportCanvasAsPng(
      selected[i],
      aspect,
      qualityPercent,
      `jinggel-jinggel-frame-${String(i + 1).padStart(2, '0')}.png`
    );
    onProgress?.(Math.round(((i + 1) / selected.length) * 100));
    await new Promise((resolve) => setTimeout(resolve, 160));
  }
  return selected.length;
}

// Di APK, unduhan browser tidak jalan: simpan ke album "jinggel" di galeri.
async function saveToGallery(blob: Blob, filename: string): Promise<void> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // Tipe video bisa memuat koma (codecs=a,b), jadi potong di penanda base64
      const url = String(reader.result);
      resolve(url.slice(url.indexOf('base64,') + 7));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
  const { path: root } = await Media.getAlbumsPath();
  await Media.createAlbum({ name: 'jinggel' }).catch(() => {}); // sudah ada = tidak masalah
  const options = {
    path: uri,
    albumIdentifier: `${root}/jinggel`,
    fileName: filename.replace(/\.[^.]+$/, ''),
  };
  if (blob.type.startsWith('video/')) await Media.saveVideo(options);
  else await Media.savePhoto(options);
  await Filesystem.deleteFile({ path: filename, directory: Directory.Cache }).catch(() => {});
}
