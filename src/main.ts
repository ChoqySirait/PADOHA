import './ui/fonts';
import './ui/styles.css';
import { getCopy } from './core/i18n';
import { GameLoop } from './core/loop';
import { readSeedFromUrl } from './core/rng';
import { SettingsStore } from './core/settings';
import { CameraMode } from './render/camera';
import { RenderEngine, isWebGL2Available } from './render/engine';
import { AppShell } from './ui/app';
import { DebugOverlay } from './ui/debug';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
readSeedFromUrl(location.search, 7);

const store = new SettingsStore(params.get('kualitas'));

if (!isWebGL2Available(canvas)) {
  const copy = getCopy(store.current.locale);
  const msg = document.createElement('div');
  msg.className = 'status-banner';
  msg.textContent = copy.webgl2Missing;
  document.body.append(msg);
} else {
  const cameraParam = params.get('kamera');
  const stillParam = params.get('t');
  const showUiWithStill = params.get('ui') === '1';
  const debugEnabled = params.get('debug') === '1';
  const staticMode = stillParam !== null && !showUiWithStill;

  const initialMode: CameraMode = cameraParam === 'judul' ? 'title' : stillParam !== null ? 'proof' : 'title';
  let app: AppShell | null = null;
  let loop: GameLoop | null = null;

  const engine = new RenderEngine(canvas, store.current, initialMode, {
    onContextLost: () => {
      loop?.setPaused(true);
      app?.showContextLost(true);
    },
    onContextRestored: () => {
      app?.showContextLost(false);
      loop?.setPaused(false);
    },
  });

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

  if (staticMode) {
    const t = Number(stillParam);
    (window as unknown as { shot: (time: number) => void }).shot = (time: number) => {
      engine.renderStatic(time);
      debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
    };
    engine.renderStatic(t);
    debug?.update({ fps: 0, p95Ms: 0, lastFrameMs: 0 }, engine.getStats(), true);
  } else {
    app = new AppShell(store, engine);
    loop = new GameLoop({
      step: (dt) => engine.step(dt),
      render: (_alpha, simTime, frameMs) => {
        engine.renderFrame(simTime, frameMs);
        debug?.update(loop!.getMetrics(), engine.getStats());
      },
    });
    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
    void Promise.all([engine.warmup(), fontsReady]).then(() => {
      loop!.start();
      app!.finishLoading();
    });
  }
}
