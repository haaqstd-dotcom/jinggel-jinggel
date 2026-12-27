export type ToolMode = 'squish' | 'place' | 'brush' | 'eraser';

export type AspectRatio = 'original' | '1:1' | '4:5' | '16:9' | '9:16';

export type ExportFormat = 'png' | 'gif' | 'mp4';

export type AutoBouncePattern = 'alternating' | 'double' | 'playful';

export interface CheekPoint {
  id: string;
  label: string;
  /** Normalized 0..1 coordinates relative to image width/height */
  nx: number;
  ny: number;
  /** Radius in image pixels (synced with areaSize when placing or individually adjustable) */
  radius: number;
}

export interface PhysicsParams {
  softness: number; // 0..100 (falloff width & smoothness)
  squish: number; // 0..100 (deformation magnitude & squash-stretch)
  wobble: number; // 0..100 (secondary oscillation after release)
  bounce: number; // 0..100 (overshoot / elastic rebound)
  stiffness: number; // 0.1..1.0
  damping: number; // 0.0..1.0
  mass: number; // 0.5..2.5
  areaSize: number; // 40..240 px (default radius for placed cheek zones)
  brushWidth: number; // 10..200 px
}

export interface SpringState {
  id: string;
  /** Base normalized origin (0..1) */
  originX: number;
  originY: number;
  /** Current offset in image pixels */
  dx: number;
  dy: number;
  /** Current velocity in image pixels / second */
  vx: number;
  vy: number;
  /** Target offset while being dragged or driven by Auto Bounce */
  targetDx: number;
  targetDy: number;
  /** Radius in image pixels */
  radius: number;
  /** Secondary jelly wobble phase & amplitude */
  wobbleAmp: number;
  wobblePhase: number;
  /** Whether a pointer is actively holding this spring */
  active: boolean;
  /** Whether driven by the soft brush mask rather than a named cheek point */
  isMaskPull?: boolean;
}

export interface SampleImage {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  defaultCheeks: Array<{ label: string; nx: number; ny: number; radiusRatio: number }>;
}

export interface PhysicsPreset {
  id: string;
  name: string;
  description: string;
  params: Partial<PhysicsParams>;
}

export interface LoadedImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  name: string;
  originalWidth: number;
  originalHeight: number;
  wasDownscaled: boolean;
}

export interface RecordingResult {
  id: string;
  createdAt: number;
  durationMs: number;
  fps: number;
  width: number;
  height: number;
  videoBlob?: Blob;
  videoUrl?: string;
  videoMimeType?: string;
  gifFrames: HTMLCanvasElement[];
}

export interface UndoSnapshot {
  cheeks: CheekPoint[];
  maskDataUrl: string | null;
}

export const DEFAULT_PARAMS: PhysicsParams = {
  softness: 68,
  squish: 65,
  wobble: 58,
  bounce: 62,
  stiffness: 0.48,
  damping: 0.34,
  mass: 1.0,
  areaSize: 112,
  brushWidth: 72,
};

export const PHYSICS_PRESETS: PhysicsPreset[] = [
  {
    id: 'mochi',
    name: 'Mochi Segar',
    description: 'Lembut, kenyal, dan hangat saat ditarik',
    params: {
      softness: 72,
      squish: 65,
      wobble: 52,
      bounce: 56,
      stiffness: 0.46,
      damping: 0.36,
      mass: 1.05,
    },
  },
  {
    id: 'jelly',
    name: 'Jeli Kenyal',
    description: 'Super goyang dengan getaran panjang',
    params: {
      softness: 62,
      squish: 80,
      wobble: 90,
      bounce: 88,
      stiffness: 0.62,
      damping: 0.16,
      mass: 0.85,
    },
  },
  {
    id: 'marshmallow',
    name: 'Marshmallow',
    description: 'Sangat empuk dengan pantulan pelan',
    params: {
      softness: 88,
      squish: 56,
      wobble: 35,
      bounce: 38,
      stiffness: 0.28,
      damping: 0.56,
      mass: 1.35,
    },
  },
  {
    id: 'membal',
    name: 'Ekstra Membal',
    description: 'Cepat kembali dan penuh overshoot lucu',
    params: {
      softness: 58,
      squish: 88,
      wobble: 74,
      bounce: 94,
      stiffness: 0.82,
      damping: 0.22,
      mass: 0.78,
    },
  },
];

export const SAMPLE_IMAGES: SampleImage[] = [
  {
    id: 'mochi-cat',
    name: 'Kucing Mochi',
    subtitle: 'Pipi tembam siap tarik',
    url: '/samples/mochi-cat.svg',
    defaultCheeks: [
      { label: 'Pipi Kiri', nx: 0.275, ny: 0.6, radiusRatio: 0.145 },
      { label: 'Pipi Kanan', nx: 0.725, ny: 0.6, radiusRatio: 0.145 },
    ],
  },
  {
    id: 'pastel-bunny',
    name: 'Kelinci Pastel',
    subtitle: 'Lembut & super imut',
    url: '/samples/pastel-bunny.svg',
    defaultCheeks: [
      { label: 'Pipi Kiri', nx: 0.295, ny: 0.625, radiusRatio: 0.14 },
      { label: 'Pipi Kanan', nx: 0.705, ny: 0.625, radiusRatio: 0.14 },
    ],
  },
  {
    id: 'chibi-bear',
    name: 'Beruang Chibi',
    subtitle: 'Manis & membal',
    url: '/samples/chibi-bear.svg',
    defaultCheeks: [
      { label: 'Pipi Kiri', nx: 0.275, ny: 0.61, radiusRatio: 0.145 },
      { label: 'Pipi Kanan', nx: 0.725, ny: 0.61, radiusRatio: 0.145 },
    ],
  },
];
