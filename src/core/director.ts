import { Vector3 } from 'three';
import { Autopilot } from '../game/autopilot';
import { Session } from '../game/session';
import { RenderEngine } from '../render/engine';
import { Hud } from '../ui/hud';
import { AudioEngine, Sound, createLiveAudio } from './audio';
import { getCopy } from './i18n';
import { InputController } from './input';
import { createRng } from './rng';
import { AppSettings, SettingsStore } from './settings';

/** Menghubungkan aturan permainan dengan gambar, suara, dan HUD. */
export class Director {
  readonly session: Session;
  readonly hud: Hud;
  private engine!: RenderEngine;
  private audio: AudioEngine | null = null;
  private readonly input: InputController;
  private readonly bot = new Autopilot();
  private readonly rnd: () => number;
  private slow = 0;
  private bolt = 0;
  private nextBolt = 9;
  private thunderIn = 0;
  private readonly rel = new Vector3();

  constructor(canvas: HTMLCanvasElement, private readonly store: SettingsStore, seed: number, private readonly autopilot: boolean) {
    this.rnd = createRng(seed);
    this.input = new InputController(canvas);
    this.session = new Session({
      dragon: (s) => {
        const d = this.session?.dragon;
        if (!d || this.session.phase === 'idle') return;
        if (s === 'rise') this.sound('growl', d.points[0]!);
        if (s === 'aim') {
          this.sound('roar', d.points[0]!, 1.1);
          this.engine.effects.roar(d.mouth, d.look);
        }
        if (s === 'sink' || s === 'rise') {
          const c = d.points[30]!;
          this.engine.effects.splash(c.x, c.z, 2);
          this.sound('splash', c, 1.1);
        }
        if (s === 'stun') this.sound('growl', d.points[0]!, 1.4);
      },
      shot: (at) => this.sound('shoot', at),
      fireball: (kind, f) => {
        this.engine.effects.fireballHit(kind, f.position);
        if (kind === 'guard') {
          this.sound('guard', f.position);
          this.slow = Math.max(this.slow, 0.16);
        } else if (kind === 'water') {
          this.sound('splash', f.position);
          this.sound('boom', f.position, 0.4);
        } else if (kind !== 'fade') this.sound('boom', f.position);
      },
      hurt: () => {
        this.audio?.play('hurt');
        this.engine.bird.flashHurt();
        this.hud.hurtFlash();
      },
      bound: (n, at) => {
        this.engine.effects.bound(at);
        this.audio?.play(n === this.session.knots.length ? 'win' : 'bound');
        if (n === this.session.knots.length) this.audio?.play('bound');
        this.hud.bound(n);
        this.slow = 0.55;
      },
      dash: () => this.audio?.play('dash'),
      bump: (at) => {
        this.sound('bump', at);
        this.engine.effects.shake = Math.max(this.engine.effects.shake, 0.4);
      },
      phase: (p) => {
        if (p === 'won' || p === 'lost') {
          this.input.enabled = false;
          this.input.release();
          this.hud.finish(this.session);
        }
      },
    });
    this.hud = new Hud(getCopy(store.current.locale).hud, this.session.knots.length, () => this.play());
    this.applySettings(store.current);
    store.subscribe((s) => this.applySettings(s));
    const unlock = (): void => {
      this.audio ??= createLiveAudio();
      const ctx = this.audio?.ctx;
      if (ctx instanceof AudioContext && ctx.state !== 'running') void ctx.resume();
      this.applySettings(this.store.current);
    };
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      const ctx = this.audio?.ctx;
      if (ctx instanceof AudioContext) void (document.hidden ? ctx.suspend() : ctx.resume());
    });
  }

  attach(engine: RenderEngine): void {
    this.engine = engine;
    engine.onFlap = () => this.audio?.play('flap');
  }

  play(): void {
    this.session.start(-20, 13, 34, 0.1);
    this.engine.bird.resetTrail(this.session.flight.position);
    this.engine.cameraRig.startPlay();
    this.hud.show(true);
    this.input.release();
    this.input.enabled = true;
    this.nextBolt = 7;
  }

  quit(): void {
    this.input.enabled = false;
    this.input.release();
    if (this.session.phase !== 'idle') this.session.stop();
    this.engine.cameraRig.returnToTitle();
    this.hud.show(false);
  }

  ui(sound: 'move' | 'select'): void {
    this.audio?.play(sound);
  }

  step(dt: number): void {
    // Gerak lambat sesaat setelah ikatan mengunci atau tangkisan tepat.
    this.slow = Math.max(0, this.slow - dt);
    const k = this.slow > 0 && !this.store.current.reducedMotion ? 0.35 : 1;
    const c = this.input.sample();
    if (this.autopilot && this.session.phase === 'playing') this.bot.drive(this.session, c);
    this.session.step(dt * k, c);
  }

  frame(alpha: number, dt: number): void {
    const s = this.session;
    this.lightning(dt);
    this.engine.render(alpha, dt);
    if (s.phase !== 'idle') this.hud.update(s, dt);
    if (!this.audio) return;
    const f = s.flight;
    const playing = s.phase === 'playing' || s.phase === 'won';
    let near = Infinity;
    for (let i = 0; i < s.dragon.points.length; i += 6) near = Math.min(near, s.dragon.points[i]!.distanceTo(f.position));
    const fight = s.dragon.state === 'swim' || s.dragon.state === 'sink' ? 0.35 : 0.8;
    this.audio.ambience({
      speed: f.dashing ? 80 : f.speed, altitude: playing ? f.altitude : 9, storm: s.storm, boost: f.boosting, playing,
      tension: s.phase === 'playing' ? Math.min(1, fight + s.boundCount * 0.15) : 0,
      dragonNear: playing ? 1 / (1 + near * 0.05) : 0.35, dragonSpeed: s.dragon.speed,
    });
    this.audio.winding(s.active?.progress ?? 0);
  }

  private lightning(dt: number): void {
    const s = this.session;
    this.bolt = Math.max(0, this.bolt - dt * 3.4);
    const flicker = this.bolt > 0 ? this.bolt * (0.55 + 0.45 * Math.sin(this.bolt * 46)) : 0;
    this.engine.flash = Math.max(0, flicker) * (this.store.current.reducedMotion ? 0.25 : 1);
    if (s.phase === 'playing') {
      this.nextBolt -= dt * (0.7 + s.boundCount * 0.5);
      if (this.nextBolt <= 0) {
        this.bolt = 1;
        this.thunderIn = 0.5 + this.rnd() * 1.4;
        this.nextBolt = 9 + this.rnd() * 13;
      }
    }
    if (this.thunderIn > 0) {
      this.thunderIn -= dt;
      if (this.thunderIn <= 0) this.audio?.play('thunder', this.rnd() - 0.5, 0, 0.8);
    }
  }

  private sound(name: Sound, at: Vector3, power = 1): void {
    if (!this.audio) return;
    const cam = this.engine.cameraRig.camera;
    this.rel.copy(at).applyMatrix4(cam.matrixWorldInverse);
    const d = this.rel.length();
    this.audio.play(name, this.rel.x / Math.max(d, 12), d, power);
  }

  private applySettings(s: AppSettings): void {
    this.input.sensitivity = s.sensitivity;
    this.input.invertY = s.invertY;
    this.hud.setCopy(getCopy(s.locale).hud);
    this.audio?.setVolumes(s.volume, s.musicVolume, s.effectsVolume);
  }
}
