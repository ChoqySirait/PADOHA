import {
  AA_ORDER,
  BLOOM_ORDER,
  BRIGHTNESS_DEFAULT,
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  ConcretePreset,
  DETAIL_ORDER,
  FOV_DEFAULT,
  FOV_MAX,
  FOV_MIN,
  GRAPHICS_PRESETS,
  GraphicsPresetValues,
  LOCALE_ORDER,
  Locale,
  PRESET_ORDER,
  QualityPreset,
  RENDER_SCALE_MAX,
  RENDER_SCALE_MIN,
  TEXT_SCALE_ORDER,
  TextScale,
} from '../config/graphics';
import { readStorage, writeStorage } from './storage';

export const SETTINGS_STORAGE_KEY = 'padoha.settings.v2';

export interface AppSettings extends GraphicsPresetValues {
  readonly preset: QualityPreset;
  readonly brightness: number;
  readonly fov: number;
  readonly reducedMotion: boolean;
  readonly textScale: TextScale;
  readonly locale: Locale;
  readonly volume: number;
  readonly musicVolume: number;
  readonly effectsVolume: number;
  readonly sensitivity: number;
  readonly invertY: boolean;
}

export type QualityPatch = Partial<GraphicsPresetValues>;
export type SettingsPatch = Partial<Omit<AppSettings, 'preset'>>;
export type SettingsListener = (settings: AppSettings) => void;

const QUALITY_KEYS: readonly (keyof GraphicsPresetValues)[] = [
  'renderScale',
  'maxDpr',
  'waterDetail',
  'dragonDetail',
  'bloom',
  'antialias',
  'reflections',
];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && list.includes(value as T);

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createDefaultSettings(): AppSettings {
  return {
    preset: 'auto',
    ...GRAPHICS_PRESETS.high,
    brightness: BRIGHTNESS_DEFAULT,
    fov: FOV_DEFAULT,
    reducedMotion: detectReducedMotion(),
    textScale: 'normal',
    locale: 'id',
    volume: 0.8,
    musicVolume: 0.7,
    effectsVolume: 1,
    sensitivity: 1,
    invertY: false,
  };
}

export function applyPreset(current: AppSettings, preset: Exclude<QualityPreset, 'custom'>): AppSettings {
  const source: ConcretePreset = preset === 'auto' ? 'high' : preset;
  return {
    ...current,
    preset,
    ...GRAPHICS_PRESETS[source],
  };
}

export function updateQualityOption(current: AppSettings, patch: QualityPatch): AppSettings {
  let changed = false;
  const next: AppSettings = { ...current };
  for (const key of QUALITY_KEYS) {
    if (key in patch && patch[key] !== undefined && patch[key] !== current[key]) {
      changed = true;
    }
  }
  const merged: AppSettings = {
    ...next,
    ...patch,
    renderScale: patch.renderScale !== undefined
      ? clamp(patch.renderScale, RENDER_SCALE_MIN, RENDER_SCALE_MAX)
      : next.renderScale,
    maxDpr: patch.maxDpr !== undefined ? clamp(patch.maxDpr, 0.75, 2.0) : next.maxDpr,
  };
  return changed ? { ...merged, preset: 'custom' } : merged;
}

export function sanitizeSettings(raw: unknown): AppSettings {
  const base = createDefaultSettings();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;

  const preset = isOneOf(PRESET_ORDER, obj.preset) ? obj.preset : base.preset;
  const seeded = preset !== 'custom' ? applyPreset(base, preset) : base;

  const num = (value: unknown, min: number, max: number, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;

  return {
    preset,
    renderScale: num(obj.renderScale, RENDER_SCALE_MIN, RENDER_SCALE_MAX, seeded.renderScale),
    maxDpr: num(obj.maxDpr, 0.75, 2.0, seeded.maxDpr),
    waterDetail: isOneOf(DETAIL_ORDER, obj.waterDetail) ? obj.waterDetail : seeded.waterDetail,
    dragonDetail: isOneOf(DETAIL_ORDER, obj.dragonDetail) ? obj.dragonDetail : seeded.dragonDetail,
    bloom: isOneOf(BLOOM_ORDER, obj.bloom) ? obj.bloom : seeded.bloom,
    antialias: isOneOf(AA_ORDER, obj.antialias) ? obj.antialias : seeded.antialias,
    reflections: typeof obj.reflections === 'boolean' ? obj.reflections : seeded.reflections,
    brightness: num(obj.brightness, BRIGHTNESS_MIN, BRIGHTNESS_MAX, base.brightness),
    fov: Math.round(num(obj.fov, FOV_MIN, FOV_MAX, base.fov)),
    reducedMotion: typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : base.reducedMotion,
    textScale: isOneOf(TEXT_SCALE_ORDER, obj.textScale) ? obj.textScale : base.textScale,
    locale: isOneOf(LOCALE_ORDER, obj.locale) ? obj.locale : base.locale,
    volume: num(obj.volume, 0, 1, base.volume),
    musicVolume: num(obj.musicVolume, 0, 1, base.musicVolume),
    effectsVolume: num(obj.effectsVolume, 0, 1, base.effectsVolume),
    sensitivity: num(obj.sensitivity, 0.4, 1.8, base.sensitivity),
    invertY: typeof obj.invertY === 'boolean' ? obj.invertY : base.invertY,
  };
}

export function parseQualityUrlParam(param: string | null): Exclude<QualityPreset, 'custom'> | null {
  if (!param) return null;
  switch (param.toLowerCase()) {
    case 'rendah':
    case 'low':
      return 'low';
    case 'sedang':
    case 'medium':
      return 'medium';
    case 'tinggi':
    case 'high':
      return 'high';
    case 'ultra':
      return 'ultra';
    case 'otomatis':
    case 'auto':
      return 'auto';
    default:
      return null;
  }
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window
    || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
}

export function loadStoredSettings(): AppSettings {
  const raw = readStorage(SETTINGS_STORAGE_KEY);
  if (!raw) {
    const base = createDefaultSettings();
    return detectTouchDevice() ? applyPreset(base, 'low') : base;
  }
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export class SettingsStore {
  private state: AppSettings;
  private readonly listeners = new Set<SettingsListener>();

  constructor(urlQualityParam: string | null = null) {
    this.state = loadStoredSettings();
    const override = parseQualityUrlParam(urlQualityParam);
    if (override) {
      // Timpa sesi saja agar parameter URL tidak merusak pilihan tersimpan pengguna.
      this.state = applyPreset(this.state, override);
    }
  }

  get current(): AppSettings {
    return this.state;
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setPreset(preset: Exclude<QualityPreset, 'custom'>): void {
    this.commit(applyPreset(this.state, preset));
  }

  updateQuality(patch: QualityPatch): void {
    this.commit(updateQualityOption(this.state, patch));
  }

  update(patch: SettingsPatch): void {
    const qualityPatch: QualityPatch = {
      ...(patch.renderScale !== undefined ? { renderScale: patch.renderScale } : {}),
      ...(patch.maxDpr !== undefined ? { maxDpr: patch.maxDpr } : {}),
      ...(patch.waterDetail !== undefined ? { waterDetail: patch.waterDetail } : {}),
      ...(patch.dragonDetail !== undefined ? { dragonDetail: patch.dragonDetail } : {}),
      ...(patch.bloom !== undefined ? { bloom: patch.bloom } : {}),
      ...(patch.antialias !== undefined ? { antialias: patch.antialias } : {}),
      ...(patch.reflections !== undefined ? { reflections: patch.reflections } : {}),
    };
    const next = updateQualityOption(this.state, qualityPatch);
    this.commit({
      ...next,
      ...(patch.brightness !== undefined
        ? { brightness: clamp(patch.brightness, BRIGHTNESS_MIN, BRIGHTNESS_MAX) }
        : {}),
      ...(patch.fov !== undefined ? { fov: Math.round(clamp(patch.fov, FOV_MIN, FOV_MAX)) } : {}),
      ...(patch.reducedMotion !== undefined ? { reducedMotion: patch.reducedMotion } : {}),
      ...(patch.textScale !== undefined ? { textScale: patch.textScale } : {}),
      ...(patch.locale !== undefined ? { locale: patch.locale } : {}),
      ...(patch.volume !== undefined ? { volume: clamp(patch.volume, 0, 1) } : {}),
      ...(patch.musicVolume !== undefined ? { musicVolume: clamp(patch.musicVolume, 0, 1) } : {}),
      ...(patch.effectsVolume !== undefined ? { effectsVolume: clamp(patch.effectsVolume, 0, 1) } : {}),
      ...(patch.sensitivity !== undefined ? { sensitivity: clamp(patch.sensitivity, 0.4, 1.8) } : {}),
      ...(patch.invertY !== undefined ? { invertY: patch.invertY } : {}),
    });
  }

  reset(): void {
    this.commit(createDefaultSettings());
  }

  private commit(next: AppSettings): void {
    this.state = next;
    writeStorage(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
