import { describe, expect, it, vi } from 'vitest';
import {
  ADAPTIVE_LADDER,
  ADAPTIVE_WINDOW_FRAMES,
  ConcretePreset,
  GRAPHICS_PRESETS,
} from '../src/config/graphics';
import { AdaptiveQualityController } from '../src/core/adaptive';
import {
  SETTINGS_STORAGE_KEY,
  SettingsStore,
  applyPreset,
  createDefaultSettings,
  loadStoredSettings,
  sanitizeSettings,
  updateQualityOption,
} from '../src/core/settings';

function mockLocalStorage(storage: Storage): () => void {
  const previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: { localStorage: Storage } }).window = { localStorage: storage };
  return () => {
    (globalThis as { window?: unknown }).window = previousWindow;
  };
}

describe('Preset grafis dan setelan', () => {
  it('setiap preset menghasilkan nilai tepat sesuai tabel konfigurasi', () => {
    const presets: ConcretePreset[] = ['low', 'medium', 'high', 'ultra'];
    const base = createDefaultSettings();
    for (const preset of presets) {
      const next = applyPreset(base, preset);
      const expected = GRAPHICS_PRESETS[preset];
      expect(next.preset).toBe(preset);
      expect(next.renderScale).toBe(expected.renderScale);
      expect(next.maxDpr).toBe(expected.maxDpr);
      expect(next.waterDetail).toBe(expected.waterDetail);
      expect(next.dragonDetail).toBe(expected.dragonDetail);
      expect(next.bloom).toBe(expected.bloom);
      expect(next.antialias).toBe(expected.antialias);
      expect(next.reflections).toBe(expected.reflections);
    }
  });

  it('mengubah satu opsi grafis memindahkan preset ke custom', () => {
    const base = applyPreset(createDefaultSettings(), 'high');
    expect(updateQualityOption(base, { waterDetail: 'low' }).preset).toBe('custom');
    expect(updateQualityOption(base, { dragonDetail: 'medium' }).preset).toBe('custom');
    expect(updateQualityOption(base, { bloom: 'off' }).preset).toBe('custom');
    expect(updateQualityOption(base, { antialias: 'off' }).preset).toBe('custom');
    expect(updateQualityOption(base, { renderScale: 0.9 }).preset).toBe('custom');
    expect(updateQualityOption(base, { reflections: false }).preset).toBe('custom');
    // Mengubah ke nilai yang sama tidak mengubah preset.
    expect(updateQualityOption(base, { waterDetail: 'high' }).preset).toBe('high');
  });

  it('data simpanan rusak atau tidak sah kembali ke bawaan', () => {
    const defaults = createDefaultSettings();
    expect(sanitizeSettings(null)).toEqual(defaults);
    expect(sanitizeSettings('bukan-objek')).toEqual(defaults);
    expect(sanitizeSettings([])).toEqual(defaults);

    const weird = sanitizeSettings({
      preset: 'tidak-ada',
      renderScale: 99,
      waterDetail: 'kosmik',
      bloom: 123,
      brightness: Number.NaN,
      fov: -50,
      locale: 'xx',
      textScale: 'raksasa',
    });
    expect(weird.preset).toBe(defaults.preset);
    expect(weird.renderScale).toBe(1.5);
    expect(weird.waterDetail).toBe(defaults.waterDetail);
    expect(weird.bloom).toBe(defaults.bloom);
    expect(weird.brightness).toBe(defaults.brightness);
    expect(weird.fov).toBe(45);
    expect(weird.locale).toBe('id');
    expect(weird.textScale).toBe('normal');

    const map = new Map<string, string>([[SETTINGS_STORAGE_KEY, '{rusak-json']]);
    const restore = mockLocalStorage({
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => { map.set(k, v); },
      removeItem: (k) => { map.delete(k); },
      clear: () => { map.clear(); },
      key: () => null,
      length: 1,
    });
    try {
      expect(loadStoredSettings()).toEqual(defaults);
    } finally {
      restore();
    }
  });

  it('tidak melempar galat saat localStorage diblokir browser', () => {
    const blocked: Storage = {
      getItem: vi.fn(() => { throw new Error('SecurityError'); }),
      setItem: vi.fn(() => { throw new Error('QuotaExceededError'); }),
      removeItem: vi.fn(() => { throw new Error('SecurityError'); }),
      clear: vi.fn(() => { throw new Error('SecurityError'); }),
      key: () => null,
      length: 0,
    };
    const restore = mockLocalStorage(blocked);
    try {
      const store = new SettingsStore('rendah');
      expect(store.current.preset).toBe('low');
      expect(() => store.update({ brightness: 1.2 })).not.toThrow();
      expect(store.current.brightness).toBe(1.2);
    } finally {
      restore();
    }
  });
});

describe('AdaptiveQualityController', () => {
  it('turun berurutan, selalu berhenti di dasar, dan tidak bolak-balik', () => {
    const controller = new AdaptiveQualityController();
    const history: number[] = [controller.currentIndex];

    // Beri beban berat berulang; harus turun satu per satu sampai ujung tangga.
    for (let window = 0; window < ADAPTIVE_LADDER.length + 5; window++) {
      for (let i = 0; i < ADAPTIVE_WINDOW_FRAMES; i++) {
        controller.recordFrame(33.3);
      }
      history.push(controller.currentIndex);
    }

    expect(controller.isAtFloor).toBe(true);
    expect(controller.currentIndex).toBe(ADAPTIVE_LADDER.length - 1);
    for (let i = 1; i < history.length; i++) {
      expect(history[i]!).toBeGreaterThanOrEqual(history[i - 1]!);
    }

    // Beban ringan maupun berat bergantian tidak pernah menaikkan tingkat kembali.
    for (let window = 0; window < 10; window++) {
      const ms = window % 2 === 0 ? 8.3 : 45.0;
      for (let i = 0; i < ADAPTIVE_WINDOW_FRAMES; i++) {
        expect(controller.recordFrame(ms)).toBeNull();
      }
      expect(controller.currentIndex).toBe(ADAPTIVE_LADDER.length - 1);
    }
  });

  it('tidak turun bila p95 masih di bawah ambang dan tidak naik kembali', () => {
    const controller = new AdaptiveQualityController();
    for (let i = 0; i < ADAPTIVE_WINDOW_FRAMES; i++) {
      expect(controller.recordFrame(16.0)).toBeNull();
    }
    expect(controller.currentIndex).toBe(0);

    // Satu jendela lambat -> turun ke DPR 1.25.
    let step = null;
    for (let i = 0; i < ADAPTIVE_WINDOW_FRAMES; i++) {
      step = controller.recordFrame(28.0);
    }
    expect(step?.maxDpr).toBe(1.25);
    expect(controller.currentIndex).toBe(1);

    // Banyak jendela cepat -> tetap di langkah 1 (tidak bolak-balik).
    for (let w = 0; w < 6; w++) {
      for (let i = 0; i < ADAPTIVE_WINDOW_FRAMES; i++) {
        expect(controller.recordFrame(6.0)).toBeNull();
      }
      expect(controller.currentIndex).toBe(1);
    }
  });
});
