import { PhysicsParams, SpringState } from '../types';

const EPS_DISP = 0.08;
const EPS_VEL = 0.35;

/**
 * Advances all elastic spring states by `dt` seconds using clamped semi-implicit Euler
 * integration so motion remains silky smooth and never explodes on slow frames.
 */
export function stepSprings(
  springs: SpringState[],
  params: PhysicsParams,
  dt: number
): boolean {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.045);

  // Map user-friendly sliders to tuned spring constants
  const kBase = 48 + params.stiffness * 320; // stiffness: 0.1..1.0 -> ~80..368
  const bounceFactor = 1 - (params.bounce / 100) * 0.72; // higher bounce -> less damping
  const dampingCoeff = (2.2 + params.damping * 20) * bounceFactor;
  const invMass = 1 / Math.max(0.45, params.mass);
  const wobbleStrength = params.wobble / 100;

  let anyMoving = false;

  for (const s of springs) {
    if (s.active) {
      // Follow pointer quickly with tiny organic lag
      const followRate = 18 + params.stiffness * 22;
      const ax = (s.targetDx - s.dx) * followRate;
      const ay = (s.targetDy - s.dy) * followRate;
      s.vx = s.vx * 0.52 + ax * 0.48;
      s.vy = s.vy * 0.52 + ay * 0.48;
      s.dx += (s.targetDx - s.dx) * Math.min(1, safeDt * 24);
      s.dy += (s.targetDy - s.dy) * Math.min(1, safeDt * 24);
      s.wobbleAmp = Math.min(1, Math.hypot(s.dx, s.dy) / 140) * wobbleStrength;
      anyMoving = true;
      continue;
    }

    // Spring-damper force toward targetDx / targetDy (usually 0,0 when released)
    const fx = -kBase * (s.dx - s.targetDx) - dampingCoeff * s.vx;
    const fy = -kBase * (s.dy - s.targetDy) - dampingCoeff * s.vy;

    // Integrate velocity & position (semi-implicit Euler)
    s.vx += fx * invMass * safeDt;
    s.vy += fy * invMass * safeDt;

    // Add gentle overshoot boost when crossing zero with high bounce
    const distBefore = Math.hypot(s.dx - s.targetDx, s.dy - s.targetDy);
    s.dx += s.vx * safeDt;
    s.dy += s.vy * safeDt;
    const distAfter = Math.hypot(s.dx - s.targetDx, s.dy - s.targetDy);

    // Clamp extreme runaway displacement safely
    const maxOffset = Math.max(180, s.radius * 2.4);
    const mag = Math.hypot(s.dx, s.dy);
    if (mag > maxOffset) {
      const ratio = maxOffset / mag;
      s.dx *= ratio;
      s.dy *= ratio;
      s.vx *= 0.65;
      s.vy *= 0.65;
    }

    // Secondary jelly wobble oscillation
    if (s.wobbleAmp > 0.008 && wobbleStrength > 0.01) {
      s.wobblePhase += safeDt * (16 + params.stiffness * 18);
      const decay = Math.exp(-safeDt * (2.1 + params.damping * 5.2 - wobbleStrength * 1.1));
      s.wobbleAmp *= decay;
    } else {
      s.wobbleAmp = 0;
    }

    // Snap tiny residual jitter to exact rest
    if (
      Math.abs(s.dx - s.targetDx) < EPS_DISP &&
      Math.abs(s.dy - s.targetDy) < EPS_DISP &&
      Math.abs(s.vx) < EPS_VEL &&
      Math.abs(s.vy) < EPS_VEL &&
      s.wobbleAmp < 0.01
    ) {
      s.dx = s.targetDx;
      s.dy = s.targetDy;
      s.vx = 0;
      s.vy = 0;
      s.wobbleAmp = 0;
    } else if (distBefore > 0 || distAfter > 0 || s.wobbleAmp > 0) {
      anyMoving = true;
    }
  }

  return anyMoving;
}

/**
 * Computes effective displacement including the secondary jelly wobble shimmer.
 */
export function getEffectiveDisplacement(
  spring: SpringState,
  params: PhysicsParams
): { dx: number; dy: number; scaleBulge: number } {
  const squishFactor = 0.28 + (params.squish / 100) * 1.18;
  const wobbleStrength = params.wobble / 100;

  // Secondary micro-oscillation perpendicular + radial
  const shimmer =
    spring.wobbleAmp *
    wobbleStrength *
    14 *
    Math.sin(spring.wobblePhase);

  const dx = spring.dx * squishFactor + shimmer * 0.45;
  const dy = spring.dy * squishFactor + Math.cos(spring.wobblePhase * 1.25) * spring.wobbleAmp * wobbleStrength * 6;

  // Volume-preserving subtle squash-and-stretch factor
  const pullMag = Math.hypot(dx, dy);
  const scaleBulge = Math.min(0.32, (pullMag / Math.max(40, spring.radius)) * 0.18 * squishFactor);

  return { dx, dy, scaleBulge };
}
