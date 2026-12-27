import {
  AA_ORDER,
  BLOOM_ORDER,
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  DETAIL_ORDER,
  FOV_MAX,
  FOV_MIN,
  LOCALE_ORDER,
  QualityPreset,
  RENDER_SCALE_MAX,
  RENDER_SCALE_MIN,
  TEXT_SCALE_ORDER,
} from '../config/graphics';
import { Copy } from '../core/i18n';
import { AppSettings, SettingsStore } from '../core/settings';

export type SettingsTab = 'graphics' | 'sound' | 'controls' | 'comfort' | 'language';

export interface StepRowSpec {
  readonly kind: 'step';
  readonly id: string;
  readonly getValueText: (s: AppSettings, c: Copy, fs: boolean) => string;
  readonly step: (dir: -1 | 1, store: SettingsStore, onToggleFs: () => void) => void;
}

export interface SliderRowSpec {
  readonly kind: 'slider';
  readonly id: string;
  readonly min: number;
  readonly max: number;
  readonly stepSize: number;
  readonly getValue: (s: AppSettings) => number;
  readonly format: (value: number) => string;
  readonly setValue: (value: number, store: SettingsStore) => void;
}

export type SettingRowSpec = StepRowSpec | SliderRowSpec;

const SELECTABLE_PRESETS: readonly Exclude<QualityPreset, 'custom'>[] = [
  'auto',
  'low',
  'medium',
  'high',
  'ultra',
];

function cycle<T>(list: readonly T[], current: T, dir: -1 | 1): T {
  const idx = list.indexOf(current);
  const start = idx === -1 ? 0 : idx;
  return list[(start + list.length + dir) % list.length]!;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

function volumeRow(id: 'volume' | 'musicVolume' | 'effectsVolume'): SliderRowSpec {
  return {
    kind: 'slider', id, min: 0, max: 1, stepSize: 0.05,
    getValue: (s) => s[id],
    format: percent,
    setValue: (v, store) => store.update({ [id]: Math.round(v * 100) / 100 }),
  };
}

export const SETTINGS_ROWS: Readonly<Record<SettingsTab, readonly SettingRowSpec[]>> = {
  graphics: [
    {
      kind: 'step',
      id: 'preset',
      getValueText: (s, c) => c.presetNames[s.preset],
      step: (dir, store) => {
        const current = store.current.preset === 'custom' ? 'high' : store.current.preset;
        store.setPreset(cycle(SELECTABLE_PRESETS, current, dir));
      },
    },
    {
      kind: 'slider',
      id: 'renderScale',
      min: RENDER_SCALE_MIN,
      max: RENDER_SCALE_MAX,
      stepSize: 0.05,
      getValue: (s) => s.renderScale,
      format: (v) => `${Math.round(v * 100)}%`,
      setValue: (v, store) => store.updateQuality({ renderScale: Math.round(v * 100) / 100 }),
    },
    {
      kind: 'step',
      id: 'waterDetail',
      getValueText: (s, c) => c.detailNames[s.waterDetail],
      step: (dir, store) => {
        store.updateQuality({ waterDetail: cycle(DETAIL_ORDER, store.current.waterDetail, dir) });
      },
    },
    {
      kind: 'step',
      id: 'dragonDetail',
      getValueText: (s, c) => c.detailNames[s.dragonDetail],
      step: (dir, store) => {
        store.updateQuality({ dragonDetail: cycle(DETAIL_ORDER, store.current.dragonDetail, dir) });
      },
    },
    {
      kind: 'step',
      id: 'bloom',
      getValueText: (s, c) => c.bloomNames[s.bloom],
      step: (dir, store) => {
        store.updateQuality({ bloom: cycle(BLOOM_ORDER, store.current.bloom, dir) });
      },
    },
    {
      kind: 'step',
      id: 'antialias',
      getValueText: (s, c) => c.aaNames[s.antialias],
      step: (dir, store) => {
        store.updateQuality({ antialias: cycle(AA_ORDER, store.current.antialias, dir) });
      },
    },
    {
      kind: 'step',
      id: 'reflections',
      getValueText: (s, c) => (s.reflections ? c.on : c.off),
      step: (_dir, store) => {
        store.updateQuality({ reflections: !store.current.reflections });
      },
    },
    {
      kind: 'slider',
      id: 'brightness',
      min: BRIGHTNESS_MIN,
      max: BRIGHTNESS_MAX,
      stepSize: 0.05,
      getValue: (s) => s.brightness,
      format: (v) => `${Math.round(v * 100)}%`,
      setValue: (v, store) => store.update({ brightness: Math.round(v * 100) / 100 }),
    },
    {
      kind: 'slider',
      id: 'fov',
      min: FOV_MIN,
      max: FOV_MAX,
      stepSize: 1,
      getValue: (s) => s.fov,
      format: (v) => `${Math.round(v)}°`,
      setValue: (v, store) => store.update({ fov: Math.round(v) }),
    },
    {
      kind: 'step',
      id: 'fullscreen',
      getValueText: (_s, c, fs) => (fs ? c.on : c.off),
      step: (_dir, _store, onToggleFs) => onToggleFs(),
    },
  ],
  sound: [volumeRow('volume'), volumeRow('musicVolume'), volumeRow('effectsVolume')],
  controls: [
    {
      kind: 'slider', id: 'sensitivity', min: 0.4, max: 1.8, stepSize: 0.05,
      getValue: (s) => s.sensitivity,
      format: percent,
      setValue: (v, store) => store.update({ sensitivity: Math.round(v * 100) / 100 }),
    },
    {
      kind: 'step', id: 'invertY',
      getValueText: (s, c) => (s.invertY ? c.on : c.off),
      step: (_dir, store) => store.update({ invertY: !store.current.invertY }),
    },
  ],
  comfort: [
    {
      kind: 'step',
      id: 'reducedMotion',
      getValueText: (s, c) => (s.reducedMotion ? c.on : c.off),
      step: (_dir, store) => store.update({ reducedMotion: !store.current.reducedMotion }),
    },
    {
      kind: 'step',
      id: 'textScale',
      getValueText: (s, c) => c.textScaleNames[s.textScale],
      step: (dir, store) => {
        store.update({ textScale: cycle(TEXT_SCALE_ORDER, store.current.textScale, dir) });
      },
    },
  ],
  language: [
    {
      kind: 'step',
      id: 'locale',
      getValueText: (s, c) => c.localeNames[s.locale],
      step: (dir, store) => {
        store.update({ locale: cycle(LOCALE_ORDER, store.current.locale, dir) });
      },
    },
  ],
};
