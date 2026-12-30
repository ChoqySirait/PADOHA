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
  const director = new Director(canvas, store, readSeedFromUrl(location.search, 7), params.get('autopilot') === '1');
  const app = new AppShell(store, director);
  const debug = params.get('debug') === '1' ? new DebugOverlay(document.body) : null;
  const loop = new GameLoop({
    step: (dt) => director.step(dt),
    render: (alpha, _time, frameMs) => {
      const frameDt = Math.min(frameMs / 1000, 0.05);
      app.tick(frameDt);
      director.frame(alpha, frameDt);
      engine.measure(frameMs);
      if (debug) {
        const s = director.session;
        const actLabel = s.campaign.act ? `${s.campaign.act} (${s.campaign.stage})` : s.campaign.stage;
        debug.update(loop.getMetrics(), engine.getStats(), actLabel, s.attacks.current);
      }
    },
  });
  const engine = new RenderEngine(canvas, store.current, director.session, {
    onContextLost: () => {
      loop.setPaused(true);
      app.showContextLost(true);
    },
    onContextRestored: () => {
      app.showContextLost(false);
      loop.setPaused(false);
    },
  });
  director.attach(engine);
  store.subscribe((next) => engine.applySettings(next));
  addEventListener('resize', () => engine.resize());

  // ?uji=1: waktu dimajukan manual oleh alat tangkapan layar, bukan oleh jam.
  if (params.get('uji') === '1') {
    const run = (seconds: number): void => {
      for (let i = 0; i < Math.round(seconds * 60); i++) director.step(1 / 60);
    };
    Object.assign(window, { padoha: { director, engine, app, run, draw: (dt = 1 / 60) => director.frame(1, dt) } });
    void engine.warmup().then(() => app.finishLoading());
  } else {
    void Promise.all([engine.warmup(), document.fonts.ready]).then(() => {
      loop.start();
      app.finishLoading();
      if (startAct !== null) {
        app.setMode('play');
        director.play(startAct, 'normal');
      }
    });
  }
}
