import { useCallback, useRef } from 'react';
import { CheekPoint, PhysicsParams, SpringState, ToolMode } from '../types';
import { paintMaskBlob } from '../engine/imageLoader';

export interface PointerInteractionOptions {
  tool: ToolMode;
  imageWidth: number;
  imageHeight: number;
  params: PhysicsParams;
  cheeks: CheekPoint[];
  springsRef: React.MutableRefObject<SpringState[]>;
  maskCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onMaskChanged: () => void;
  onBeforeMutate: () => void;
  onAddCheek: (nx: number, ny: number) => void;
  onUpdateCheek: (id: string, nx: number, ny: number) => void;
  onSelectCheek?: (id: string | null) => void;
  onRequestRender: () => void;
  onFirstInteract?: () => void;
  getCanvasImageCoords: (clientX: number, clientY: number) => {
    x: number;
    y: number;
    nx: number;
    ny: number;
    inside: boolean;
  } | null;
}

interface ActivePointer {
  mode: 'squish' | 'paint' | 'move-cheek';
  springId?: string;
  cheekId?: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  isTempSpring?: boolean;
}

export function usePointerInteraction(opts: PointerInteractionOptions) {
  const pointersRef = useRef<Map<number, ActivePointer>>(new Map());
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const paintStrokeSegment = useCallback(
    (x0: number, y0: number, x1: number, y1: number, erase: boolean) => {
      const mask = optsRef.current.maskCanvasRef.current;
      if (!mask) return;
      const ctx = mask.getContext('2d');
      if (!ctx) return;

      const scaleX = mask.width / Math.max(1, optsRef.current.imageWidth);
      const scaleY = mask.height / Math.max(1, optsRef.current.imageHeight);
      const radius = (optsRef.current.params.brushWidth / 2) * ((scaleX + scaleY) / 2);

      const dist = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(1, Math.ceil(dist / Math.max(3, optsRef.current.params.brushWidth * 0.16)));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = (x0 + (x1 - x0) * t) * scaleX;
        const py = (y0 + (y1 - y0) * t) * scaleY;
        paintMaskBlob(ctx, px, py, radius, erase, erase ? 0.95 : 0.72);
      }
    },
    []
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const o = optsRef.current;
      const pt = o.getCanvasImageCoords(e.clientX, e.clientY);
      if (!pt) return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture isn't supported
      }

      o.onFirstInteract?.();

      if (o.tool === 'brush' || o.tool === 'eraser') {
        o.onBeforeMutate();
        paintStrokeSegment(pt.x, pt.y, pt.x, pt.y, o.tool === 'eraser');
        o.onMaskChanged();
        o.onRequestRender();
        pointersRef.current.set(e.pointerId, {
          mode: 'paint',
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
        });
        return;
      }

      if (o.tool === 'place') {
        // Check if grabbing an existing cheek marker to reposition it
        const hit = o.cheeks.find((c) => {
          const cx = c.nx * o.imageWidth;
          const cy = c.ny * o.imageHeight;
          const hitRadius = Math.max(32, c.radius * 0.65);
          return Math.hypot(pt.x - cx, pt.y - cy) <= hitRadius;
        });

        o.onBeforeMutate();
        if (hit) {
          o.onSelectCheek?.(hit.id);
          pointersRef.current.set(e.pointerId, {
            mode: 'move-cheek',
            cheekId: hit.id,
            startX: pt.x,
            startY: pt.y,
            lastX: pt.x,
            lastY: pt.y,
          });
        } else {
          o.onAddCheek(clamp01(pt.nx), clamp01(pt.ny));
          o.onRequestRender();
        }
        return;
      }

      // Default: 'squish' mode (supports multi-touch simultaneous pulls!)
      const springs = o.springsRef.current;
      let nearest: SpringState | null = null;
      let bestDist = Infinity;

      for (const s of springs) {
        if (s.active) continue;
        const sx = s.originX * o.imageWidth;
        const sy = s.originY * o.imageHeight;
        const d = Math.hypot(pt.x - sx, pt.y - sy);
        if (d < Math.max(s.radius * 1.35, 95) && d < bestDist) {
          bestDist = d;
          nearest = s;
        }
      }

      if (nearest) {
        nearest.active = true;
        nearest.targetDx = 0;
        nearest.targetDy = 0;
        o.onSelectCheek?.(nearest.id);
        pointersRef.current.set(e.pointerId, {
          mode: 'squish',
          springId: nearest.id,
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          isTempSpring: false,
        });
      } else {
        // Free grab anywhere on the image / painted mask!
        const tempId = `pull-${e.pointerId}-${Date.now()}`;
        const freeSpring: SpringState = {
          id: tempId,
          originX: clamp01(pt.nx),
          originY: clamp01(pt.ny),
          dx: 0,
          dy: 0,
          vx: 0,
          vy: 0,
          targetDx: 0,
          targetDy: 0,
          radius: o.params.areaSize,
          wobbleAmp: 0,
          wobblePhase: Math.random() * Math.PI * 2,
          active: true,
          isMaskPull: true,
        };
        springs.push(freeSpring);
        pointersRef.current.set(e.pointerId, {
          mode: 'squish',
          springId: tempId,
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          isTempSpring: true,
        });
      }
      o.onRequestRender();
    },
    [paintStrokeSegment]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const info = pointersRef.current.get(e.pointerId);
      if (!info) return;
      const o = optsRef.current;
      const pt = o.getCanvasImageCoords(e.clientX, e.clientY);
      if (!pt) return;

      if (info.mode === 'paint') {
        paintStrokeSegment(info.lastX, info.lastY, pt.x, pt.y, o.tool === 'eraser');
        info.lastX = pt.x;
        info.lastY = pt.y;
        o.onMaskChanged();
        o.onRequestRender();
        return;
      }

      if (info.mode === 'move-cheek' && info.cheekId) {
        o.onUpdateCheek(info.cheekId, clamp01(pt.nx), clamp01(pt.ny));
        info.lastX = pt.x;
        info.lastY = pt.y;
        o.onRequestRender();
        return;
      }

      if (info.mode === 'squish' && info.springId) {
        const s = o.springsRef.current.find((sp) => sp.id === info.springId);
        if (s) {
          const maxDrag = Math.max(150, s.radius * 2.1);
          const rawDx = pt.x - info.startX;
          const rawDy = pt.y - info.startY;
          // Soft rubbery resistance past normal stretch distance
          const dist = Math.hypot(rawDx, rawDy);
          if (dist > 0.01) {
            const resisted = maxDrag * Math.tanh(dist / maxDrag);
            s.targetDx = (rawDx / dist) * resisted;
            s.targetDy = (rawDy / dist) * resisted;
          } else {
            s.targetDx = 0;
            s.targetDy = 0;
          }
        }
        info.lastX = pt.x;
        info.lastY = pt.y;
        o.onRequestRender();
      }
    },
    [paintStrokeSegment]
  );

  const releasePointer = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const info = pointersRef.current.get(e.pointerId);
    if (!info) return;
    const o = optsRef.current;

    if (info.mode === 'squish' && info.springId) {
      const s = o.springsRef.current.find((sp) => sp.id === info.springId);
      if (s) {
        s.active = false;
        s.targetDx = 0;
        s.targetDy = 0;
        // Inject juicy recoil & jelly wobble based on drag stretch!
        const stretch = Math.hypot(s.dx, s.dy);
        if (stretch > 4) {
          s.wobbleAmp = Math.min(1, (stretch / 95) * (0.45 + (o.params.wobble / 100) * 0.8));
          s.wobblePhase = 0;
          // Slight opposite velocity kick for extra playful snap-back
          const kick = 0.65 + (o.params.bounce / 100) * 1.45;
          s.vx -= s.dx * kick * 1.4;
          s.vy -= s.dy * kick * 1.4;
        }
      }
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    pointersRef.current.delete(e.pointerId);
    o.onRequestRender();
  }, []);

  const cancelAllPointers = useCallback(() => {
    for (const s of optsRef.current.springsRef.current) {
      s.active = false;
      s.targetDx = 0;
      s.targetDy = 0;
    }
    pointersRef.current.clear();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: releasePointer,
    onPointerCancel: releasePointer,
    cancelAllPointers,
  };
}

function clamp01(v: number): number {
  return Math.min(0.96, Math.max(0.04, v));
}
