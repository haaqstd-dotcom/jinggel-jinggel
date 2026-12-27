import { LoadedImage, PhysicsParams, SpringState } from '../types';
import { getEffectiveDisplacement } from './springPhysics';
import { drawMeshGL } from './glMesh';

export interface MaskSampler {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  hasPaintedPixels: boolean;
}

/**
 * Extracts alpha values from the soft brush mask canvas for ultra-fast vertex sampling.
 */
export function extractMaskSampler(maskCanvas: HTMLCanvasElement | null): MaskSampler | null {
  if (!maskCanvas) return null;
  const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = maskCanvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Quick sparse scan to see if any area is painted
  let hasPaintedPixels = false;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] > 12) {
      hasPaintedPixels = true;
      break;
    }
  }

  return { width, height, data, hasPaintedPixels };
}

function sampleMaskAlpha(sampler: MaskSampler | null, nx: number, ny: number): number {
  if (!sampler || !sampler.hasPaintedPixels) return 1;
  const x = Math.min(sampler.width - 1, Math.max(0, Math.round(nx * (sampler.width - 1))));
  const y = Math.min(sampler.height - 1, Math.max(0, Math.round(ny * (sampler.height - 1))));
  const idx = (y * sampler.width + x) * 4 + 3;
  return sampler.data[idx] / 255;
}

/**
 * Computes the mesh grid resolution based on image aspect ratio.
 * ~30x30 gives silky smooth cheek curves while maintaining 60 FPS on Canvas 2D.
 */
function getGridResolution(width: number, height: number): { cols: number; rows: number } {
  const base = 28;
  const aspect = width / Math.max(1, height);
  if (aspect >= 1) {
    return { cols: base, rows: Math.max(18, Math.round(base / aspect)) };
  }
  return { cols: Math.max(18, Math.round(base * aspect)), rows: base };
}

/**
 * Renders the deformed image onto the target canvas context using a textured
 * triangle mesh in Canvas 2D. This architecture is decoupled so a WebGL shader
 * backend can be swapped in seamlessly in the future.
 */
export function renderDeformedImage(
  ctx: CanvasRenderingContext2D,
  image: LoadedImage,
  springs: SpringState[],
  params: PhysicsParams,
  maskSampler: MaskSampler | null,
  destX = 0,
  destY = 0,
  destW = image.width,
  destH = image.height
): void {
  const activeDisplacements = springs
    .map((s) => ({
      spring: s,
      ...getEffectiveDisplacement(s, params),
    }))
    .filter((d) => Math.hypot(d.dx, d.dy) > 0.12 || d.scaleBulge > 0.004);

  // Fast path: if nothing is deformed, draw crisp image directly
  if (activeDisplacements.length === 0) {
    ctx.drawImage(image.canvas, destX, destY, destW, destH);
    return;
  }

  const { cols, rows } = getGridResolution(image.width, image.height);
  const srcW = image.width;
  const srcH = image.height;
  const scaleX = destW / srcW;
  const scaleY = destH / srcH;

  // Softness controls falloff width & gentle Gaussian curve
  const softnessSpread = 0.72 + (params.softness / 100) * 1.15;

  const vertsX = new Float32Array((cols + 1) * (rows + 1));
  const vertsY = new Float32Array((cols + 1) * (rows + 1));

  // Precompute deformed vertex positions
  for (let r = 0; r <= rows; r++) {
    const ny = r / rows;
    const py = ny * srcH;
    // Gently pin the outermost border so edges never tear away from frame
    const edgeY = Math.min(ny, 1 - ny);
    const borderWeightY = edgeY >= 0.04 ? 1 : edgeY / 0.04;

    for (let c = 0; c <= cols; c++) {
      const nx = c / cols;
      const px = nx * srcW;
      const edgeX = Math.min(nx, 1 - nx);
      const borderWeightX = edgeX >= 0.04 ? 1 : edgeX / 0.04;
      const borderWeight = Math.min(borderWeightX, borderWeightY);

      let totalDx = 0;
      let totalDy = 0;

      if (borderWeight > 0.001) {
        const maskWeight = maskSampler?.hasPaintedPixels
          ? Math.max(0, sampleMaskAlpha(maskSampler, nx, ny))
          : 1;

        for (const item of activeDisplacements) {
          const sx = item.spring.originX * srcW;
          const sy = item.spring.originY * srcH;
          const relX = px - sx;
          const relY = py - sy;
          const distSq = relX * relX + relY * relY;
          const effRadius = Math.max(36, item.spring.radius * softnessSpread);
          const cutoffSq = effRadius * effRadius * 2.6;

          if (distSq > cutoffSq) continue;

          // Smooth Gaussian bell falloff
          const sigmaSq = effRadius * effRadius * 0.56;
          const falloff = Math.exp(-distSq / (2 * sigmaSq));

          // Combine Gaussian falloff with painted cheek mask
          // If it's a cheek anchor spring, allow slight bleed near center even if user didn't paint right there
          const localMask = item.spring.isMaskPull
            ? Math.pow(maskWeight, 0.72)
            : 0.38 + 0.62 * maskWeight;

          const w = falloff * localMask * borderWeight;

          // Add subtle radial puff/bulge perpendicular to the pull vector
          const bulge = 1 + item.scaleBulge * falloff * 0.35;
          totalDx += item.dx * w + relX * (bulge - 1) * w * 0.45;
          totalDy += item.dy * w + relY * (bulge - 1) * w * 0.45;
        }
      }

      const idx = r * (cols + 1) + c;
      vertsX[idx] = destX + (px + totalDx) * scaleX;
      vertsY[idx] = destY + (py + totalDy) * scaleY;
    }
  }

  if (drawMeshGL(ctx, image.canvas, vertsX, vertsY, cols, rows)) return;

  // Cadangan tanpa WebGL: draw textured triangle mesh
  const srcStepX = srcW / cols;
  const srcStepY = srcH / rows;
  const img = image.canvas;

  for (let r = 0; r < rows; r++) {
    const sy0 = r * srcStepY;
    const sy1 = (r + 1) * srcStepY;
    const rowOff = r * (cols + 1);
    const nextRowOff = (r + 1) * (cols + 1);

    for (let c = 0; c < cols; c++) {
      const sx0 = c * srcStepX;
      const sx1 = (c + 1) * srcStepX;

      const i00 = rowOff + c;
      const i10 = rowOff + c + 1;
      const i01 = nextRowOff + c;
      const i11 = nextRowOff + c + 1;

      const dx00 = vertsX[i00];
      const dy00 = vertsY[i00];
      const dx10 = vertsX[i10];
      const dy10 = vertsY[i10];
      const dx01 = vertsX[i01];
      const dy01 = vertsY[i01];
      const dx11 = vertsX[i11];
      const dy11 = vertsY[i11];

      // Upper-left triangle
      drawTexturedTriangle(ctx, img, sx0, sy0, sx1, sy0, sx0, sy1, dx00, dy00, dx10, dy10, dx01, dy01);
      // Lower-right triangle
      drawTexturedTriangle(ctx, img, sx1, sy0, sx1, sy1, sx0, sy1, dx10, dy10, dx11, dy11, dx01, dy01);
    }
  }
}

/**
 * Draws a single affine-mapped textured triangle with tiny outward expansion
 * to eliminate hairline antialiasing seams between adjacent triangles in Canvas 2D.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): void {
  const denom = u0 * (v1 - v2) - v0 * (u1 - u2) + (u1 * v2 - u2 * v1);
  if (Math.abs(denom) < 1e-4) return;

  // Slightly expand triangle vertices outward from centroid to prevent seam gaps
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const eps = 0.65;
  const ex0 = expandPoint(x0, cx, eps);
  const ey0 = expandPoint(y0, cy, eps);
  const ex1 = expandPoint(x1, cx, eps);
  const ey1 = expandPoint(y1, cy, eps);
  const ex2 = expandPoint(x2, cx, eps);
  const ey2 = expandPoint(y2, cy, eps);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  const m11 = (x0 * (v1 - v2) - v0 * (x1 - x2) + (x1 * v2 - x2 * v1)) / denom;
  const m12 = (y0 * (v1 - v2) - v0 * (y1 - y2) + (y1 * v2 - y2 * v1)) / denom;
  const m21 = -(x0 * (u1 - u2) - u0 * (x1 - x2) + (x1 * u2 - x2 * u1)) / denom;
  const m22 = -(y0 * (u1 - u2) - u0 * (y1 - y2) + (y1 * u2 - y2 * u1)) / denom;
  const dx =
    (u0 * (v1 * x2 - v2 * x1) - v0 * (u1 * x2 - u2 * x1) + (u1 * v2 - u2 * v1) * x0) /
    denom;
  const dy =
    (u0 * (v1 * y2 - v2 * y1) - v0 * (u1 * y2 - u2 * y1) + (u1 * v2 - u2 * v1) * y0) /
    denom;

  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function expandPoint(val: number, center: number, eps: number): number {
  const diff = val - center;
  if (Math.abs(diff) < 0.01) return val;
  return val + Math.sign(diff) * eps;
}
