import './ui/fonts';
import './ui/styles.css';
import { ActId } from './config/acts';
import { Director } from './core/director';
import { getCopy } from './core/i18n';
import { GameLoop } from './core/loop';
import { readSeedFromUrl } from './core/rng';
import { SettingsStore } from './core/settings';
import { RenderEngine, isWebGL2Available } from './render/engine';
import { AppShell } from './ui/app';
import { DebugOverlay } from './ui/debug';

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

const canvas = document.getElementById('c') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
const store = new SettingsStore(params.get('kualitas'));
const babakRaw = Number(params.get('babak'));
const startAct: ActId | null = babakRaw === 1 || babakRaw === 2 || babakRaw === 3 || babakRaw === 4 ? babakRaw : null;

if (!isWebGL2Available(canvas)) {
  const msg = document.createElement('div');
  msg.className = 'status-banner';
  msg.textContent = getCopy(store.current.locale).webgl2Missing;
  document.body.append(msg);
} else {
  const initialCopy = getCopy(store.current.locale);
  const director = new Director(canvas, store, readSeedFromUrl(location.search, 7), params.get('autopilot') === '1');
  const app = new AppShell(store, director);
  const debug = params.get('debug') === '1'
    ? new DebugOverlay(document.body, initialCopy.debugCopyReport, initialCopy.debugCopied)
    : null;
  let engine: RenderEngine | null = null;
  const loop = new GameLoop({
    step: (dt) => director.step(dt),
    render: (alpha, _time, frameMs) => {
      if (!engine) return;
      const frameDt = Math.min(frameMs / 1000, 0.05);
      app.tick(frameDt);
      director.frame(alpha, frameDt);
      engine.measure(frameMs);
      if (debug) {
        const s = director.session;
        const stats = engine.getStats();
        const actLabel = s.campaign.act ? `${s.campaign.act} (${s.campaign.stage})` : s.campaign.stage;
        debug.record(frameMs, stats, actLabel);
        debug.update(loop.getMetrics(), stats, actLabel, s.attacks.current);
      }
    },
  });

  const createEngine = (): RenderEngine => {
    const created = new RenderEngine(canvas, store.current, director.session, {
      onContextLost: () => {
        loop.setPaused(true);
        app.showContextLost(true);
      },
      onContextRestored: () => {
        app.showContextLost(false);
        loop.setPaused(false);
      },
    });
    director.attach(created);
    store.subscribe((next) => {
      created.applySettings(next);
      const copy = getCopy(next.locale);
      debug?.setCopy(copy.debugCopyReport, copy.debugCopied);
    });
    addEventListener('resize', () => created.resize());
    return created;
  };

  // ?uji=1: waktu dimajukan manual oleh alat tangkapan layar, bukan oleh jam.
  if (params.get('uji') === '1') {
    engine = createEngine();
    const run = (seconds: number): void => {
      for (let i = 0; i < Math.round(seconds * 60); i++) director.step(1 / 60);
    };
    Object.assign(window, { padoha: { director, engine, app, run, draw: (dt = 1 / 60) => director.frame(1, dt) } });
    void engine.warmup(async (stage) => {
      if (stage === 'shaders') app.setLoadingProgress(0.62, 'shaders');
      else if (stage === 'frame') app.setLoadingProgress(0.9, 'warmup');
      else app.setLoadingProgress(1, 'ready');
    }).then(() => app.finishLoading());
  } else {
    const boot = async (): Promise<void> => {
      app.setLoadingProgress(0.1, 'fonts');
      await nextFrame();
      await document.fonts.ready;

      app.setLoadingProgress(0.3, 'world');
      await nextFrame();
      engine = createEngine();

      await engine.warmup(async (stage) => {
        if (stage === 'shaders') app.setLoadingProgress(0.62, 'shaders');
        else if (stage === 'frame') app.setLoadingProgress(0.9, 'warmup');
        else app.setLoadingProgress(1, 'ready');
        await nextFrame();
      });

      loop.start();
      app.finishLoading();
      if (startAct !== null) {
        app.setMode('play');
        director.play(startAct, 'normal');
      }
    };
    void boot();
  }
}
