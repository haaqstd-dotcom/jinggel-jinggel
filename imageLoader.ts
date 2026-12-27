import { LoadedImage } from '../types';

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_PREVIEW_DIMENSION = 1024; // keeps Canvas 2D mesh smooth on mobile & desktop

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `Ukuran file terlalu besar (${sizeMb} MB). Maksimal 15 MB.`;
  }
  return null;
}

function drawToNormalizedCanvas(
  source: HTMLImageElement,
  name: string,
  originalWidth: number,
  originalHeight: number
): LoadedImage {
  const maxDim = Math.max(originalWidth, originalHeight, 1);
  const scale = maxDim > MAX_PREVIEW_DIMENSION ? MAX_PREVIEW_DIMENSION / maxDim : 1;
  const width = Math.max(64, Math.round(originalWidth * scale));
  const height = Math.max(64, Math.round(originalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung Canvas 2D.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  return {
    canvas,
    width,
    height,
    name,
    originalWidth,
    originalHeight,
    wasDownscaled: scale < 1,
  };
}

export async function loadImageFromFile(file: File): Promise<LoadedImage> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    if (!origW || !origH) {
      throw new Error('Gambar tidak memiliki dimensi yang valid.');
    }
    return drawToNormalizedCanvas(img, file.name, origW, origH);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadImageFromUrl(url: string, name: string): Promise<LoadedImage> {
  const img = await loadHtmlImage(url);
  const origW = img.naturalWidth || img.width || 800;
  const origH = img.naturalHeight || img.height || 800;
  return drawToNormalizedCanvas(img, name, origW, origH);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar. Pastikan file tidak rusak.'));
    img.src = src;
  });
}

/**
 * Helper to create a clean default mask canvas matching the image dimensions,
 * optionally seeded with soft radial blobs at given cheek positions.
 */
export function createCheekMaskCanvas(
  width: number,
  height: number,
  cheeks: Array<{ nx: number; ny: number; radius: number }> = []
): HTMLCanvasElement {
  const mask = document.createElement('canvas');
  // Downscale mask slightly for fast lookups and naturally soft edges
  const scale = Math.min(1, 256 / Math.max(width, height));
  mask.width = Math.max(32, Math.round(width * scale));
  mask.height = Math.max(32, Math.round(height * scale));

  const ctx = mask.getContext('2d');
  if (!ctx) return mask;
  ctx.clearRect(0, 0, mask.width, mask.height);

  for (const cheek of cheeks) {
    paintMaskBlob(ctx, cheek.nx * mask.width, cheek.ny * mask.height, cheek.radius * scale * 1.15, false);
  }

  return mask;
}

export function paintMaskBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  erase: boolean,
  strength = 0.85
): void {
  const r = Math.max(4, radius);
  ctx.save();
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  const grad = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
  grad.addColorStop(0, `rgba(255, 92, 168, ${strength})`);
  grad.addColorStop(0.55, `rgba(255, 92, 168, ${strength * 0.65})`);
  grad.addColorStop(1, 'rgba(255, 92, 168, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
