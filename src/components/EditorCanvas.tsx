import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut, Move } from 'lucide-react';
import {
  AutoBouncePattern,
  CheekPoint,
  LoadedImage,
  PhysicsParams,
  SpringState,
  ToolMode,
} from '../types';
import { extractMaskSampler, MaskSampler, renderDeformedImage } from '../engine/deformation';
import { stepSprings } from '../engine/springPhysics';
import {
  AutoBounceState,
  createAutoBounceState,
  releaseAutoBounce,
  stepAutoBounce,
} from '../engine/animation';
import { usePointerInteraction } from '../hooks/usePointerInteraction';

export interface EditorCanvasHandle {
  getCleanCanvas: () => HTMLCanvasElement | null;
  resetDeformation: () => void;
  jigglePulse: () => void;
  getAutoBouncePhase: () => { progress: number; beatLabel: string; running: boolean };
}

interface EditorCanvasProps {
  image: LoadedImage;
  tool: ToolMode;
  params: PhysicsParams;
  cheeks: CheekPoint[];
  selectedCheekId: string | null;
  showMask: boolean;
  autoBounce: boolean;
  autoBouncePattern: AutoBouncePattern;
  isRecording: boolean;
  maskCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  maskVersion: number;
  onMaskChanged: () => void;
  onBeforeMutate: () => void;
  onAddCheek: (nx: number, ny: number) => void;
  onUpdateCheek: (id: string, nx: number, ny: number) => void;
  onSelectCheek: (id: string | null) => void;
  onAutoBounceTick?: (progress: number, beatLabel: string) => void;
}

export const EditorCanvas = forwardRef<EditorCanvasHandle, EditorCanvasProps>(function EditorCanvas(
  {
    image,
    tool,
    params,
    cheeks,
    selectedCheekId,
    showMask,
    autoBounce,
    autoBouncePattern,
    isRecording,
    maskCanvasRef,
    maskVersion,
    onMaskChanged,
    onBeforeMutate,
    onAddCheek,
    onUpdateCheek,
    onSelectCheek,
    onAutoBounceTick,
  },
  ref
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const cleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const springsRef = useRef<SpringState[]>([]);
  const maskSamplerRef = useRef<MaskSampler | null>(null);
  const autoBounceRef = useRef<AutoBounceState>(createAutoBounceState());
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const showMaskRef = useRef(showMask);
  showMaskRef.current = showMask;
  const cheeksRef = useRef(cheeks);
  cheeksRef.current = cheeks;
  const selectedCheekRef = useRef(selectedCheekId);
  selectedCheekRef.current = selectedCheekId;
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;
  const imageRef = useRef(image);
  imageRef.current = image;
  const onAutoBounceTickRef = useRef(onAutoBounceTick);
  onAutoBounceTickRef.current = onAutoBounceTick;

  const [zoom, setZoom] = useState(1);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [stageSize, setStageSize] = useState({ width: 640, height: 520 });

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const lastUiTickRef = useRef<number>(0);
  const needsRenderRef = useRef<boolean>(true);

  // Initialize clean offscreen canvas matching loaded image
  useEffect(() => {
    const clean = document.createElement('canvas');
    clean.width = image.width;
    clean.height = image.height;
    cleanCanvasRef.current = clean;
    setHasInteracted(false);
    setZoom(1);
    needsRenderRef.current = true;
  }, [image]);

  // Sync cheek points into spring state array preserving live velocity/displacement
  useEffect(() => {
    const existing = new Map(springsRef.current.map((s) => [s.id, s]));
    const next: SpringState[] = cheeks.map((c) => {
      const prev = existing.get(c.id);
      if (prev) {
        return {
          ...prev,
          originX: c.nx,
          originY: c.ny,
          radius: c.radius,
        };
      }
      return {
        id: c.id,
        originX: c.nx,
        originY: c.ny,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        targetDx: 0,
        targetDy: 0,
        radius: c.radius,
        wobbleAmp: 0,
        wobblePhase: Math.random() * Math.PI * 2,
        active: false,
        isMaskPull: false,
      };
    });

    // Preserve active temporary free-pull springs until they settle
    for (const s of springsRef.current) {
      if (s.isMaskPull && (s.active || Math.hypot(s.dx, s.dy) > 0.2 || s.wobbleAmp > 0.02)) {
        next.push(s);
      }
    }

    springsRef.current = next;
    needsRenderRef.current = true;
  }, [cheeks]);

  // Refresh mask sampler whenever brush/eraser/reset mutates mask
  useEffect(() => {
    maskSamplerRef.current = extractMaskSampler(maskCanvasRef.current);
    needsRenderRef.current = true;
  }, [maskCanvasRef, maskVersion, image]);

  // Sync autoBounce flag & pattern
  useEffect(() => {
    const state = autoBounceRef.current;
    state.pattern = autoBouncePattern;
    if (autoBounce && !state.running) {
      state.running = true;
      state.elapsedSec = 0;
      state.beatLabel = 'Memulai...';
      needsRenderRef.current = true;
    } else if (!autoBounce && state.running) {
      state.running = false;
      state.progress = 0;
      state.beatLabel = 'Siap';
      releaseAutoBounce(springsRef.current);
      needsRenderRef.current = true;
      onAutoBounceTickRef.current?.(0, 'Siap');
    }
  }, [autoBounce, autoBouncePattern]);

  // Track stage container size for crisp auto-fit scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({
        width: Math.max(240, el.clientWidth - 28),
        height: Math.max(220, el.clientHeight - 28),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitScale = Math.min(
    stageSize.width / Math.max(1, image.width),
    stageSize.height / Math.max(1, image.height),
    1.25
  );
  const displayWidth = Math.max(120, Math.round(image.width * fitScale * zoom));
  const displayHeight = Math.max(120, Math.round(image.height * fitScale * zoom));

  const requestRender = useCallback(() => {
    needsRenderRef.current = true;
  }, []);

  // Main render function: renders clean deformed image to offscreen canvas,
  // then copies to display canvas + editor overlays (skipped during recording frames).
  const drawFrame = useCallback(() => {
    const img = imageRef.current;
    const clean = cleanCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!clean || !display) return;

    const cleanCtx = clean.getContext('2d');
    const dispCtx = display.getContext('2d');
    if (!cleanCtx || !dispCtx) return;

    // 1. Draw clean deformed image (no handles/UI)
    cleanCtx.clearRect(0, 0, clean.width, clean.height);
    renderDeformedImage(
      cleanCtx,
      img,
      springsRef.current,
      paramsRef.current,
      maskSamplerRef.current,
      0,
      0,
      clean.width,
      clean.height
    );

    // 2. Copy to visible canvas
    if (display.width !== img.width || display.height !== img.height) {
      display.width = img.width;
      display.height = img.height;
    }
    dispCtx.clearRect(0, 0, display.width, display.height);
    dispCtx.drawImage(clean, 0, 0);

    // 3. Draw editor overlays when not recording
    if (isRecordingRef.current) return;

    const activeTool = toolRef.current;
    const maskVisible =
      showMaskRef.current || activeTool === 'brush' || activeTool === 'eraser';

    if (maskVisible && maskCanvasRef.current) {
      dispCtx.save();
      dispCtx.globalAlpha = activeTool === 'brush' || activeTool === 'eraser' ? 0.56 : 0.24;
      dispCtx.drawImage(maskCanvasRef.current, 0, 0, img.width, img.height);
      dispCtx.restore();
    }

    // Draw cheek zone markers
    if (showMaskRef.current || activeTool === 'place') {
      for (const c of cheeksRef.current) {
        const spring = springsRef.current.find((s) => s.id === c.id);
        const ox = c.nx * img.width + (spring ? spring.dx * 0.65 : 0);
        const oy = c.ny * img.height + (spring ? spring.dy * 0.65 : 0);
        const isSelected = c.id === selectedCheekRef.current;
        const r = Math.min(c.radius, Math.max(img.width, img.height) * 0.35);

        dispCtx.save();
        // Dashed soft circle showing deformable zone
        dispCtx.beginPath();
        dispCtx.arc(ox, oy, r * 0.62, 0, Math.PI * 2);
        dispCtx.fillStyle = isSelected
          ? 'rgba(236, 72, 153, 0.14)'
          : 'rgba(192, 132, 252, 0.11)';
        dispCtx.fill();
        dispCtx.setLineDash([8, 7]);
        dispCtx.lineWidth = isSelected ? 3 : 2.2;
        dispCtx.strokeStyle = isSelected ? 'rgba(219, 39, 119, 0.85)' : 'rgba(139, 92, 246, 0.72)';
        dispCtx.stroke();
        dispCtx.setLineDash([]);

        // Center tactile dot
        dispCtx.beginPath();
        dispCtx.arc(ox, oy, isSelected ? 11 : 8.5, 0, Math.PI * 2);
        dispCtx.fillStyle = isSelected ? '#ec4899' : '#a855f7';
        dispCtx.fill();
        dispCtx.lineWidth = 3;
        dispCtx.strokeStyle = '#ffffff';
        dispCtx.stroke();

        // Compact pill label
        if (activeTool === 'place' || isSelected) {
          dispCtx.font = '700 13px Nunito, system-ui, sans-serif';
          const tw = dispCtx.measureText(c.label).width;
          const px = ox - tw / 2 - 8;
          const py = oy - r * 0.62 - 26;
          dispCtx.fillStyle = 'rgba(59, 29, 84, 0.84)';
          roundRect(dispCtx, px, Math.max(6, py), tw + 16, 22, 11);
          dispCtx.fill();
          dispCtx.fillStyle = '#ffffff';
          dispCtx.textBaseline = 'middle';
          dispCtx.fillText(c.label, ox - tw / 2, Math.max(6, py) + 11);
        }

        dispCtx.restore();
      }
    }
  }, [maskCanvasRef]);

  // Continuous 60fps animation loop for spring physics & auto bounce
  useEffect(() => {
    lastFrameTimeRef.current = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = now;

      const autoState = autoBounceRef.current;
      if (autoState.running) {
        stepAutoBounce(autoState, springsRef.current, paramsRef.current, dt);
        needsRenderRef.current = true;
        if (now - lastUiTickRef.current > 60) {
          lastUiTickRef.current = now;
          onAutoBounceTickRef.current?.(autoState.progress, autoState.beatLabel);
        }
      }

      const moving = stepSprings(springsRef.current, paramsRef.current, dt);
      if (moving) {
        needsRenderRef.current = true;
      }

      // Prune finished temporary free-pull springs so array stays clean
      if (springsRef.current.length > cheeksRef.current.length) {
        springsRef.current = springsRef.current.filter(
          (s) =>
            !s.isMaskPull ||
            s.active ||
            Math.hypot(s.dx, s.dy) > 0.25 ||
            Math.hypot(s.vx, s.vy) > 0.5 ||
            s.wobbleAmp > 0.015
        );
      }

      if (needsRenderRef.current) {
        drawFrame();
        needsRenderRef.current = false;
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [drawFrame]);

  // Trigger re-render when visual options change
  useEffect(() => {
    needsRenderRef.current = true;
  }, [showMask, tool, selectedCheekId, isRecording, params, zoom]);

  const getCanvasImageCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const rawNx = (clientX - rect.left) / rect.width;
    const rawNy = (clientY - rect.top) / rect.height;
    const inside = rawNx >= 0 && rawNx <= 1 && rawNy >= 0 && rawNy <= 1;
    const nx = Math.min(1, Math.max(0, rawNx));
    const ny = Math.min(1, Math.max(0, rawNy));

    return {
      x: nx * imageRef.current.width,
      y: ny * imageRef.current.height,
      nx,
      ny,
      inside,
    };
  }, []);

  const pointerHandlers = usePointerInteraction({
    tool,
    imageWidth: image.width,
    imageHeight: image.height,
    params,
    cheeks,
    springsRef,
    maskCanvasRef,
    onMaskChanged,
    onBeforeMutate,
    onAddCheek,
    onUpdateCheek,
    onSelectCheek,
    onRequestRender: requestRender,
    onFirstInteract: () => setHasInteracted(true),
    getCanvasImageCoords,
  });

  useImperativeHandle(
    ref,
    () => ({
      getCleanCanvas: () => {
        drawFrame();
        return cleanCanvasRef.current;
      },
      resetDeformation: () => {
        pointerHandlers.cancelAllPointers();
        for (const s of springsRef.current) {
          s.dx = 0;
          s.dy = 0;
          s.vx = 0;
          s.vy = 0;
          s.targetDx = 0;
          s.targetDy = 0;
          s.wobbleAmp = 0;
          s.active = false;
        }
        needsRenderRef.current = true;
      },
      jigglePulse: () => {
        const amp = 46 + (paramsRef.current.squish / 100) * 58;
        for (const s of springsRef.current) {
          const side = s.originX < 0.5 ? -1 : 1;
          s.vx += side * amp * 8;
          s.vy += (Math.random() - 0.5) * amp * 2;
          s.wobbleAmp = Math.max(s.wobbleAmp, 0.9 * (paramsRef.current.wobble / 100));
          s.wobblePhase = 0;
        }
        needsRenderRef.current = true;
      },
      getAutoBouncePhase: () => ({
        progress: autoBounceRef.current.progress,
        beatLabel: autoBounceRef.current.beatLabel,
        running: autoBounceRef.current.running,
      }),
    }),
    [drawFrame, pointerHandlers]
  );

  const cursorRadiusPx = (params.brushWidth / 2) * fitScale * zoom;
  const showBrushCursor = (tool === 'brush' || tool === 'eraser') && cursorPos !== null;

  const toolHintMap: Record<ToolMode, string> = {
    squish: 'Tarik pipi ke segala arah lalu lepas untuk membal!',
    place: 'Klik gambar untuk tambah titik pipi, atau geser titik yang ada',
    brush: 'Usap untuk menambah area elastis',
    eraser: 'Usap untuk menghapus area elastis',
  };

  return (
    <div className="canvas-stage" ref={stageRef}>
      <div className="canvas-ambient-bg" aria-hidden="true" />

      <div
        className="canvas-frame-wrap"
        style={{
          width: displayWidth,
          height: displayHeight,
        }}
        onPointerMove={(e) => {
          if (tool === 'brush' || tool === 'eraser') {
            const rect = e.currentTarget.getBoundingClientRect();
            setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          } else if (cursorPos) {
            setCursorPos(null);
          }
        }}
        onPointerLeave={() => setCursorPos(null)}
      >
        <canvas
          ref={displayCanvasRef}
          className={`editor-canvas tool-cursor-${tool}`}
          aria-label="Kanvas editor gambar interaktif jinggel-jinggel"
          style={{
            width: '100%',
            height: '100%',
            touchAction: 'none',
          }}
          {...pointerHandlers}
        />

        {showBrushCursor && cursorPos && (
          <div
            className={`brush-cursor ${tool === 'eraser' ? 'brush-cursor-eraser' : ''}`}
            style={{
              left: cursorPos.x,
              top: cursorPos.y,
              width: cursorRadiusPx * 2,
              height: cursorRadiusPx * 2,
            }}
            aria-hidden="true"
          />
        )}

        {isRecording && (
          <div className="recording-badge-overlay" role="status" aria-live="polite">
            <span className="rec-dot" />
            <span>MEREKAM</span>
          </div>
        )}

        {!hasInteracted && !autoBounce && tool === 'squish' && (
          <div className="canvas-nudge" aria-hidden="true">
            <Move size={14} />
            <span>Coba tarik pipi sekarang!</span>
          </div>
        )}
      </div>

      <div className="canvas-bottom-bar">
        <span className="canvas-tip">{toolHintMap[tool]}</span>
        <div className="zoom-controls" aria-label="Kontrol zoom kanvas">
          <button
            type="button"
            className="zoom-btn"
            aria-label="Perkecil zoom"
            title="Perkecil (-)"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
          >
            <ZoomOut size={15} />
          </button>
          <span className="zoom-value">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="zoom-btn"
            aria-label="Perbesar zoom"
            title="Perbesar (+)"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="zoom-btn zoom-btn-fit"
            aria-label="Sesuaikan ukuran kanvas"
            title="Fit layar (0)"
            onClick={() => setZoom(1)}
          >
            <Maximize2 size={14} />
            <span>Fit</span>
          </button>
        </div>
      </div>
    </div>
  );
});

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
