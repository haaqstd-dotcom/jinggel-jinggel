import { AutoBouncePattern, PhysicsParams, SpringState } from '../types';

export interface AutoBounceState {
  running: boolean;
  pattern: AutoBouncePattern;
  elapsedSec: number;
  /** Cycle duration in seconds (for timeline bar) */
  cycleDurationSec: number;
  /** Normalized 0..1 progress within current cycle */
  progress: number;
  /** Current label describing the motion beat */
  beatLabel: string;
}

export function createAutoBounceState(): AutoBounceState {
  return {
    running: false,
    pattern: 'alternating',
    elapsedSec: 0,
    cycleDurationSec: 2.8,
    progress: 0,
    beatLabel: 'Siap',
  };
}

/**
 * Drives cheek springs automatically in cute rhythmic squish/pull/release loops
 * so users can watch live wobble & record effortlessly without manual dragging.
 */
export function stepAutoBounce(
  state: AutoBounceState,
  springs: SpringState[],
  params: PhysicsParams,
  dt: number
): void {
  if (!state.running || springs.length === 0) return;

  state.elapsedSec += Math.min(dt, 0.05);
  const t = state.elapsedSec;
  const period = state.pattern === 'playful' ? 3.2 : state.pattern === 'double' ? 2.4 : 2.8;
  state.cycleDurationSec = period;
  const phase = (t % period) / period;
  state.progress = phase;

  const baseAmp = 34 + (params.squish / 100) * 62;
  const cheekSprings = springs.filter((s) => !s.isMaskPull);
  const targets = cheekSprings.length > 0 ? cheekSprings : springs;

  // Sort left-to-right so alternating pulls look natural
  const sorted = [...targets].sort((a, b) => a.originX - b.originX);

  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    if (s.active) continue; // never fight a user dragging directly

    const side = s.originX < 0.5 ? -1 : 1;

    if (state.pattern === 'alternating') {
      const isLeft = i % 2 === 0;
      if (isLeft) {
        if (phase < 0.24) {
          const k = easeOutCubic(phase / 0.24);
          s.targetDx = side * baseAmp * k;
          s.targetDy = Math.sin(phase * Math.PI * 2) * baseAmp * 0.22;
          state.beatLabel = 'Tarik pipi kiri';
        } else if (phase < 0.5) {
          s.targetDx = 0;
          s.targetDy = 0;
          state.beatLabel = 'Membal elastis';
        } else {
          s.targetDx = 0;
          s.targetDy = 0;
        }
      } else {
        if (phase >= 0.5 && phase < 0.74) {
          const k = easeOutCubic((phase - 0.5) / 0.24);
          s.targetDx = side * baseAmp * k;
          s.targetDy = Math.sin((phase - 0.5) * Math.PI * 2) * baseAmp * 0.22;
          state.beatLabel = 'Tarik pipi kanan';
        } else {
          s.targetDx = 0;
          s.targetDy = 0;
          if (phase >= 0.74) state.beatLabel = 'Membal elastis';
        }
      }
      // Keep wobble shimmer alive on release transitions
      if ((phase > 0.23 && phase < 0.28) || (phase > 0.73 && phase < 0.78)) {
        s.wobbleAmp = Math.max(s.wobbleAmp, 0.85 * (params.wobble / 100));
      }
    } else if (state.pattern === 'double') {
      if (phase < 0.3) {
        const k = easeOutCubic(phase / 0.3);
        s.targetDx = side * baseAmp * 0.95 * k;
        s.targetDy = baseAmp * 0.14 * k;
        state.beatLabel = 'Squish dua pipi';
      } else if (phase < 0.65) {
        s.targetDx = 0;
        s.targetDy = 0;
        state.beatLabel = 'Mantul bareng!';
      } else {
        s.targetDx = side * -baseAmp * 0.35 * Math.sin(((phase - 0.65) / 0.35) * Math.PI);
        s.targetDy = -baseAmp * 0.2 * Math.sin(((phase - 0.65) / 0.35) * Math.PI);
        state.beatLabel = 'Cubit lembut';
      }
      if (phase > 0.29 && phase < 0.34) {
        s.wobbleAmp = Math.max(s.wobbleAmp, 0.92 * (params.wobble / 100));
      }
    } else {
      // Playful wave pattern
      const wave = Math.sin(phase * Math.PI * 2 + i * 1.4);
      const lift = Math.cos(phase * Math.PI * 4 + i * 0.8);
      const pulse = Math.max(0, wave);
      s.targetDx = side * baseAmp * 0.85 * pulse;
      s.targetDy = baseAmp * 0.3 * lift * (0.4 + pulse * 0.6);
      s.wobbleAmp = Math.max(s.wobbleAmp, 0.4 * (params.wobble / 100));
      state.beatLabel = phase < 0.5 ? 'Joget kenyal' : 'Wobble ceria';
    }
  }
}

export function releaseAutoBounce(springs: SpringState[]): void {
  for (const s of springs) {
    if (!s.active) {
      s.targetDx = 0;
      s.targetDy = 0;
    }
  }
}

function easeOutCubic(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return 1 - Math.pow(1 - c, 3);
}
