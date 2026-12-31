export type QualityPreset = 'auto' | 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ConcretePreset = 'low' | 'medium' | 'high' | 'ultra';
export type DetailLevel = 'low' | 'medium' | 'high' | 'ultra';
export type BloomLevel = 'off' | 'low' | 'medium' | 'high';
export type AntiAliasLevel = 'off' | 'smaa-low' | 'smaa-medium' | 'smaa-high';
export type TextScale = 'normal' | 'large' | 'xlarge';
export type Locale = 'id' | 'en';

export interface GraphicsPresetValues {
  readonly renderScale: number;
  readonly maxDpr: number;
  readonly waterDetail: DetailLevel;
  readonly dragonDetail: DetailLevel;
  readonly bloom: BloomLevel;
  readonly antialias: AntiAliasLevel;
  readonly reflections: boolean;
}

export interface WaterDetailConfig {
  readonly gridSegments: number;
  readonly fbmOctaves: number;
  /** Skala resolusi pantulan terhadap layar */
  readonly mirrorScale: number;
  /** Kepadatan partikel 0.25 .. 1 */
  readonly particles: number;
  readonly detailNormal: 0 | 1;
}

export interface DragonDetailConfig {
  readonly bodyRadial: number;
  readonly bodyHeight: number;
  readonly spikeCount: number;
  readonly calderaSegments: number;
}

export interface BloomConfig {
  readonly enabled: boolean;
  readonly intensity: number;
  readonly luminanceThreshold: number;
  readonly luminanceSmoothing: number;
}

export interface AdaptiveStep {
  readonly label: string;
  readonly maxDpr: number;
  readonly renderScale: number;
  readonly waterDetail: DetailLevel;
  readonly dragonDetail: DetailLevel;
  readonly bloom: BloomLevel;
  readonly antialias: AntiAliasLevel;
  readonly reflections: boolean;
}

export const GRAPHICS_PRESETS: Readonly<Record<ConcretePreset, GraphicsPresetValues>> = {
  low: {
    renderScale: 0.75,
    maxDpr: 1.0,
    waterDetail: 'low',
    dragonDetail: 'low',
    bloom: 'low',
    antialias: 'off',
    reflections: false,
  },
  medium: {
    renderScale: 1.0,
    maxDpr: 1.25,
    waterDetail: 'medium',
    dragonDetail: 'medium',
    bloom: 'medium',
    antialias: 'smaa-low',
    reflections: true,
  },
  high: {
    renderScale: 1.0,
    maxDpr: 1.5,
    waterDetail: 'high',
    dragonDetail: 'high',
    bloom: 'high',
    antialias: 'smaa-medium',
    reflections: true,
  },
  ultra: {
    renderScale: 1.25,
    maxDpr: 2.0,
    waterDetail: 'ultra',
    dragonDetail: 'ultra',
    bloom: 'high',
    antialias: 'smaa-high',
    reflections: true,
  },
};

export const WATER_DETAIL_CONFIG: Readonly<Record<DetailLevel, WaterDetailConfig>> = {
  low: { gridSegments: 128, fbmOctaves: 2, mirrorScale: 0.25, particles: 0.35, detailNormal: 0 },
  medium: { gridSegments: 240, fbmOctaves: 3, mirrorScale: 0.35, particles: 0.65, detailNormal: 1 },
  high: { gridSegments: 360, fbmOctaves: 4, mirrorScale: 0.5, particles: 1, detailNormal: 1 },
  ultra: { gridSegments: 480, fbmOctaves: 5, mirrorScale: 0.75, particles: 1, detailNormal: 1 },
};

export const DRAGON_DETAIL_CONFIG: Readonly<Record<DetailLevel, DragonDetailConfig>> = {
  low: { bodyRadial: 16, bodyHeight: 180, spikeCount: 48, calderaSegments: 120 },
  medium: { bodyRadial: 22, bodyHeight: 280, spikeCount: 72, calderaSegments: 200 },
  high: { bodyRadial: 28, bodyHeight: 420, spikeCount: 92, calderaSegments: 300 },
  ultra: { bodyRadial: 36, bodyHeight: 520, spikeCount: 112, calderaSegments: 360 },
};

export const BLOOM_CONFIG: Readonly<Record<BloomLevel, BloomConfig>> = {
  off: { enabled: false, intensity: 0, luminanceThreshold: 1, luminanceSmoothing: 0.2 },
  low: { enabled: true, intensity: 0.5, luminanceThreshold: 0.85, luminanceSmoothing: 0.28 },
  medium: { enabled: true, intensity: 0.78, luminanceThreshold: 0.78, luminanceSmoothing: 0.3 },
  high: { enabled: true, intensity: 0.95, luminanceThreshold: 0.75, luminanceSmoothing: 0.3 },
};

export const ADAPTIVE_WINDOW_FRAMES = 90;
export const ADAPTIVE_DOWNGRADE_P95_MS = 24;
/** Kalau 90 frame terlalu lama terkumpul, nilai lebih awal setelah selang ini. */
export const ADAPTIVE_WINDOW_MS = 3100;
/** Di atas ini permainan tersendat berat: turun dua tingkat sekaligus. */
export const ADAPTIVE_SEVERE_MS = 60;
/** Waktu render sasaran saat uji kecepatan ketika memuat (60 FPS dengan ruang napas). */
export const BENCH_TARGET_MS = 13;

export const ADAPTIVE_LADDER: readonly AdaptiveStep[] = [
  { label: 'dpr-1.5', maxDpr: 1.5, renderScale: 1.0, waterDetail: 'high', dragonDetail: 'high', bloom: 'high', antialias: 'smaa-medium', reflections: true },
  { label: 'dpr-1.25', maxDpr: 1.25, renderScale: 1.0, waterDetail: 'high', dragonDetail: 'high', bloom: 'high', antialias: 'smaa-medium', reflections: true },
  { label: 'dpr-1.0', maxDpr: 1.0, renderScale: 1.0, waterDetail: 'high', dragonDetail: 'high', bloom: 'high', antialias: 'smaa-medium', reflections: true },
  { label: 'dpr-0.8', maxDpr: 0.8, renderScale: 1.0, waterDetail: 'high', dragonDetail: 'high', bloom: 'high', antialias: 'smaa-medium', reflections: true },
  { label: 'water-med', maxDpr: 0.8, renderScale: 1.0, waterDetail: 'medium', dragonDetail: 'high', bloom: 'medium', antialias: 'smaa-low', reflections: true },
  { label: 'water-low', maxDpr: 0.8, renderScale: 1.0, waterDetail: 'low', dragonDetail: 'medium', bloom: 'low', antialias: 'smaa-low', reflections: false },
  { label: 'post-off', maxDpr: 0.8, renderScale: 1.0, waterDetail: 'low', dragonDetail: 'medium', bloom: 'off', antialias: 'off', reflections: false },
  { label: 'dragon-low', maxDpr: 0.8, renderScale: 1.0, waterDetail: 'low', dragonDetail: 'low', bloom: 'off', antialias: 'off', reflections: false },
  { label: 'dpr-0.65', maxDpr: 0.65, renderScale: 1.0, waterDetail: 'low', dragonDetail: 'low', bloom: 'off', antialias: 'off', reflections: false },
  { label: 'dpr-0.5', maxDpr: 0.5, renderScale: 1.0, waterDetail: 'low', dragonDetail: 'low', bloom: 'off', antialias: 'off', reflections: false },
];

export const BRIGHTNESS_MIN = 0.6;
export const BRIGHTNESS_MAX = 1.5;
export const BRIGHTNESS_DEFAULT = 1.0;

export const RENDER_SCALE_MIN = 0.5;
export const RENDER_SCALE_MAX = 1.5;

export const FOV_MIN = 45;
export const FOV_MAX = 68;
export const FOV_DEFAULT = 52;

export const DETAIL_ORDER: readonly DetailLevel[] = ['low', 'medium', 'high', 'ultra'];
export const BLOOM_ORDER: readonly BloomLevel[] = ['off', 'low', 'medium', 'high'];
export const AA_ORDER: readonly AntiAliasLevel[] = ['off', 'smaa-low', 'smaa-medium', 'smaa-high'];
export const PRESET_ORDER: readonly QualityPreset[] = ['auto', 'low', 'medium', 'high', 'ultra', 'custom'];
export const TEXT_SCALE_ORDER: readonly TextScale[] = ['normal', 'large', 'xlarge'];
export const LOCALE_ORDER: readonly Locale[] = ['id', 'en'];
