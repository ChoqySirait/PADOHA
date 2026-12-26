import { GameLoop } from './core/loop';
import { SettingsStore } from './core/settings';
import { readSeedFromUrl } from './core/rng';
import { CameraMode } from './render/camera';
import { RenderEngine, isWebGL2Available } from './render/engine';
import { DebugOverlay } from './ui/debug';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
readSeedFromUrl(location.search, 7);

if (!isWebGL2Available(canvas)) {
  const msg = document.createElement('div');
  msg.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:#0a0d14;color:#ede3d0;font-family:sans-serif;text-align:center;line-height:1.5';
  msg.textContent = 'Browser ini belum mendukung WebGL2. Silakan perbarui browser atau aktifkan akselerasi grafis untuk menjalankan PADOHA.';
  document.body.append(msg);
} else {
  const store = new SettingsStore(params.get('kualitas'));
  const cameraParam = params.get('kamera');
  const stillParam = params.get('t');
  const debugEnabled = params.get('debug') === '1';

  const initialMode: CameraMode = cameraParam === 'judul' ? 'title' : stillParam !== null ? 'proof' : 'title';
  const engine = new RenderEngine(canvas, store.current, initialMode);
  const debug = debugEnabled ? new DebugOverlay(document.body) : null;

  store.subscribe((next) => {
    engine.applySettings(next);
    if (stillParam !== null) {
      engine.renderStatic(Number(stillParam));
      debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
    }
  });

  addEventListener('resize', () => {
    engine.resize();
    if (stillParam !== null) {
      debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
    }
  });

  if (stillParam !== null) {
    const t = Number(stillParam);
    (window as unknown as { shot: (time: number) => void }).shot = (time: number) => {
      engine.renderStatic(time);
      debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
    };
    engine.renderStatic(t);
    debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
  } else {
    const loop = new GameLoop({
      step: (dt) => engine.step(dt),
      render: (_alpha, simTime, frameMs) => {
        engine.renderFrame(simTime, frameMs);
        debug?.update(loop.getMetrics(), engine.getStats());
      },
    });
    void engine.warmup().then(() => {
      loop.start();
    });
  }
}
