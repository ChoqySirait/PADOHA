import { Vector3 } from 'three';
import { ACT4_RISE_DURATION, ACTS, ActId, Difficulty, RETRY_FADE_SECONDS } from '../config/acts';
import { SKILLS } from '../config/tuning';
import { Autopilot } from '../game/autopilot';
import { Session } from '../game/session';
import { RenderEngine } from '../render/engine';
import { Hud } from '../ui/hud';
import { TouchControls } from '../ui/touch';
import { AudioEngine, Sound, createLiveAudio } from './audio';
import { getCopy } from './i18n';
import { InputController } from './input';
import { createRng } from './rng';
import { recordActReached } from './save';
import { AppSettings, SettingsStore } from './settings';

/** Menghubungkan aturan permainan dengan gambar, suara, dan HUD. */
export class Director {
  readonly session: Session;
  readonly hud: Hud;
  readonly touch: TouchControls;
  paused = false;
  onPauseRequest?: () => void;
  onQuitToTitle?: () => void;
  private engine!: RenderEngine;
  private audio: AudioEngine | null = null;
  private readonly input: InputController;
  private readonly bot = new Autopilot();
  private readonly rnd: () => number;
  private hitstop = 0;
  private praiseAt = 0;
  private slow = 0;
  private retryAct: ActId | null = null;
  private retryTimer = 0;
  private bolt = 0;
  private nextBolt = 9;
  private thunderIn = 0;
  private readonly rel = new Vector3();
  private readonly markerCam = new Vector3();
  private readonly markerNdc = new Vector3();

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
        if (s === 'slam') this.sound('growl', d.points[0]!, 1.3);
        if (s === 'stun') this.sound('growl', d.points[0]!, 1.4);
      },
      attackHint: (kind) => this.hud.attackHint(kind),
      quakeImpact: (x, z) => {
        this.engine.effects.quakeImpact(x, z);
        const at = this.session.dragon.points[0]!;
        this.sound('splash', at, 1.4);
        this.sound('boom', at, 1.25);
      },
      tailSweep: (at) => this.sound('sweep', at, 1.15),
      vortexStart: () => this.audio?.play('thunder', 0, 0, 0.55),
      geyserTelegraph: (at) => {
        this.sound('growl', at, 0.55);
        this.hud.attackHint('geyser');
      },
      geyserErupt: (at) => this.sound('boom', at, 1.1),
      shot: (at) => this.sound('shoot', at),
      fireball: (kind, f) => {
        this.engine.effects.fireballHit(kind, f.position);
        if (kind === 'guard') {
          this.sound(f.perfect ? 'perfect' : 'guard', f.position, f.perfect ? 1.15 : 1);
          this.slow = Math.max(this.slow, f.perfect ? SKILLS.perfectSlowSeconds : 0.16);
          if (f.perfect) this.calloutNearBird('perfect');
        } else if (kind === 'dragon') {
          this.engine.effects.headHit(f.position);
          this.sound('roar', f.position, 1.3);
          this.sound('boom', f.position, 1.1);
        } else if (kind === 'water') {
          this.sound('splash', f.position);
          this.sound('boom', f.position, 0.4);
        } else if (kind !== 'fade') this.sound('boom', f.position);
      },
      hurt: () => {
        this.audio?.play('hurt');
        this.audio?.muffle(700, 0.5);
        this.engine.bird.flashHurt();
        this.engine.effects.hurtFeathers(this.session.flight.position);
        this.hud.hurtFlash();
        this.hitstop = Math.max(this.hitstop, 0.06);
      },
      bound: (n, at) => {
        this.engine.effects.bound(at);
        const total = this.session.enabledKnotCount;
        this.audio?.play(n === total ? 'win' : 'bound');
        if (n === total) this.audio?.play('bound');
        this.hud.bound(n, total);
        this.hitstop = Math.max(this.hitstop, 0.09);
        this.slow = 0.55;
      },
      dash: () => this.audio?.play('dash'),
      gust: (origin) => {
        this.engine.effects.gustWave(origin);
        this.audio?.play('gust');
      },
      blaze: () => {
        this.engine.effects.gateBurst(this.session.flight.position);
        this.audio?.play('blaze');
      },
      knotResist: (at) => {
        this.engine.effects.knotResist(at);
        this.sound('growl', at, 1.1);
      },
      nearMiss: () => {
        this.audio?.play('nearMiss');
        // Kata pujian tetap terasa berharga kalau jarang muncul.
        if (this.session.time < this.praiseAt) return;
        this.praiseAt = this.session.time + 7;
        this.calloutNearBird('nearMiss');
      },
      knotSlip: () => {
        this.calloutNearBird('slip');
      },
      bump: (at) => {
        this.sound('bump', at);
        this.engine.effects.shake = Math.max(this.engine.effects.shake, 0.4);
      },
      rockBump: (at) => {
        this.sound('rock', at);
        this.engine.effects.shake = Math.max(this.engine.effects.shake, 0.5);
      },
      actChange: (act) => {
        recordActReached(act);
        const cfg = ACTS[act];
        this.engine?.setMood(cfg.mood, cfg.moodSeconds);
        if (act !== 4) this.engine?.setIslandRise(0);
        this.audio?.setAct(act);
        this.audio?.setMusicSilence(false);
        if (act === 4) this.audio?.playIslandRise();
        const ac = getCopy(this.store.current.locale).acts[act];
        this.hud.showActBanner(ac.name, ac.line);
      },
      gate: (idx, at) => {
        this.engine.effects.gateBurst(at);
        this.audio?.playGate(idx);
      },
      act1Silence: (on) => {
        this.audio?.setMusicSilence(on);
      },
      act1Emerge: () => {
        const d = this.session.dragon;
        this.sound('roar', d.points[0]!, 1.2);
        this.engine.effects.roar(d.mouth, d.look);
      },
      hornPrompt: () => {
        const d = this.session.dragon;
        this.sound('roar', d.points[0]!, 1.1);
      },
      hornStrike: (at) => {
        this.engine.effects.bound(at);
        this.audio?.play('win');
        this.slow = 0.6;
      },
      lantern: (_idx, litCount, at) => {
        this.engine.effects.gateBurst(at, 0.55);
        this.audio?.playGate(litCount - 1);
      },
      actFailed: (act) => {
        this.retryAct = act;
        this.retryTimer = 0;
        this.input.enabled = false;
        this.input.release();
      },
      phase: (p) => {
        if (p === 'won' || p === 'lost') {
          this.input.enabled = false;
          this.input.release();
          this.hud.finish(this.session, this.store.current.reducedMotion);
        }
      },
    });
    this.hud = new Hud(
      getCopy(store.current.locale).hud,
      this.session.knots.length,
      () => this.play(1, this.session.campaign.difficulty),
      () => this.onQuitToTitle?.(),
    );
    this.touch = new TouchControls(this.input, getCopy(store.current.locale), (portrait) => {
      if (portrait && this.session.phase === 'playing' && !this.paused) this.onPauseRequest?.();
    });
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
      if (document.hidden && this.session.phase === 'playing' && !this.paused) this.onPauseRequest?.();
    });
  }

  attach(engine: RenderEngine): void {
    this.engine = engine;
    engine.onFlap = () => this.audio?.play('flap');
  }

  play(act: ActId = 1, difficulty: Difficulty = 'normal'): void {
    this.paused = false;
    this.retryAct = null;
    this.retryTimer = 0;
    this.hud.setRetryFade(0);
    this.audio?.setPaused(false);
    this.session.start(-20, 13, 34, 0.1, act, difficulty);
    this.engine.bird.resetTrail(this.session.flight.position);
    this.engine.cameraRig.startPlay();
    this.hud.show(true);
    this.input.release();
    this.input.enabled = true;
    this.nextBolt = 7;
    this.praiseAt = 0;
  }

  pause(): void {
    if (this.paused || this.session.phase !== 'playing') return;
    this.paused = true;
    this.input.enabled = false;
    this.input.release();
    this.audio?.setPaused(true);
    this.hud.setMarker(false, 0, 0, 0, false, false, 0);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.slow = Math.max(this.slow, 0.6);
    this.hud.setPhotoHidden(false);
    this.input.release();
    this.input.enabled = true;
    this.audio?.setPaused(false);
  }

  enterPhotoMode(): void {
    this.hud.setPhotoHidden(true);
    this.engine.cameraRig.enterPhoto(this.session.flight.position);
  }

  exitPhotoMode(): void {
    this.hud.setPhotoHidden(false);
    this.engine.cameraRig.exitPhoto();
  }

  orbitPhoto(dYaw: number, dPitch: number): void {
    this.engine.cameraRig.orbitPhoto(dYaw, dPitch);
  }

  zoomPhoto(delta: number): void {
    this.engine.cameraRig.zoomPhoto(delta);
  }

  panPhoto(right: number, forward: number, dt: number): void {
    this.engine.cameraRig.panPhoto(right, forward, dt);
  }

  capturePhoto(onBlob: (blob: Blob | null) => void): void {
    this.engine.capturePng(onBlob);
  }

  quit(): void {
    this.paused = false;
    this.retryAct = null;
    this.retryTimer = 0;
    this.hud.setPhotoHidden(false);
    this.hud.setRetryFade(0);
    this.audio?.setPaused(false);
    this.input.enabled = false;
    this.input.release();
    if (this.session.phase !== 'idle') this.session.stop();
    this.engine.setMood('turun', 2);
    this.engine.setIslandRise(0);
    this.audio?.setAct(0);
    this.audio?.setBlaze(false);
    this.audio?.setHeartbeat(false);
    this.audio?.setMusicSilence(false);
    this.engine.cameraRig.returnToTitle();
    this.hud.show(false);
  }

  ui(sound: 'move' | 'select'): void {
    this.audio?.play(sound);
  }

  step(dt: number): void {
    if (this.paused) return;
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }
    if (this.retryAct !== null) {
      this.retryTimer += dt;
      const half = RETRY_FADE_SECONDS;
      if (this.retryTimer < half) {
        this.hud.setRetryFade(this.retryTimer / half);
      } else {
        const act = this.retryAct;
        this.retryAct = null;
        this.retryTimer = 0;
        this.hud.setRetryFade(0);
        this.session.flight.reset(-20, 13, 34, 0.1);
        this.session.retryAct(act);
        this.engine.bird.resetTrail(this.session.flight.position);
        this.input.release();
        this.input.enabled = true;
      }
      return;
    }
    // Gerak lambat sesaat setelah ikatan mengunci, tangkisan tepat, atau lanjut dari jeda.
    this.slow = Math.max(0, this.slow - dt);
    const k = this.slow > 0 && !this.store.current.reducedMotion ? 0.35 : 1;
    const c = this.input.sample();
    if (this.autopilot && this.session.phase === 'playing') this.bot.drive(this.session, c);
    this.session.step(dt * k, c);
  }

  frame(alpha: number, dt: number): void {
    const s = this.session;
    if (this.input.pollStart() && s.phase === 'playing') this.onPauseRequest?.();
    const renderDt = this.paused ? 0 : dt;
    this.lightning(renderDt);
    this.engine.render(alpha, renderDt, dt);
    if (s.phase !== 'idle' && !this.paused) {
      this.hud.setDevice(this.input.lastDevice);
      this.hud.update(s, dt);
      this.touch.setVisible(s.phase === 'playing');
      this.touch.update(s);
      this.updateMarker();
    } else {
      this.touch.setVisible(false);
      this.hud.setMarker(false, 0, 0, 0, false, false, 0);
    }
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
      rain: this.engine.rainAmount,
    });
    this.audio.setAct(s.phase === 'idle' ? 0 : (s.campaign.act ?? 2));
    this.audio.setBlaze(s.skills.blazeActive);
    this.audio.setHeartbeat(s.phase === 'playing' && s.feathers === 1);
    this.audio.setMusicSilence(s.campaign.musicSilence);
    this.audio.winding(s.active?.progress ?? 0);
  }

  private updateMarker(): void {
    const s = this.session;
    if (s.phase !== 'playing') {
      this.hud.setMarker(false, 0, 0, 0, false, false, 0);
      return;
    }
    const cam = this.engine.cameraRig.camera;
    const isIsland = s.campaign.stage === 'island';
    if (s.campaign.stage === 'roar') {
      this.hud.setMarker(false, 0, 0, 0, false, false, 0);
      return;
    }
    if (isIsland && (s.campaign.islandClock < ACT4_RISE_DURATION || !s.campaign.hasUnlitLantern)) {
      this.hud.setMarker(false, 0, 0, 0, false, false, 0);
      return;
    }
    const target = isIsland
      ? s.campaign.nearestLanternPos
      : s.campaign.stage === 'gates'
        ? s.campaign.gatePos
        : s.campaign.stage === 'hornFinale'
          ? s.campaign.hornTarget
          : s.active
            ? s.active.center
            : s.dragon.points[0]!;
    const isKnot = isIsland || s.active !== null || s.campaign.stage === 'gates' || s.campaign.stage === 'hornFinale';
    const dist = target.distanceTo(s.flight.position);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 48;

    this.markerCam.copy(target).applyMatrix4(cam.matrixWorldInverse);
    const behind = this.markerCam.z >= 0;
    let sx: number;
    let sy: number;
    if (behind) {
      const rx = this.markerCam.x;
      const ry = -this.markerCam.y;
      sx = w * 0.5 + rx * w;
      sy = h * 0.5 + ry * h;
      if (Math.abs(rx) < 1e-3 && Math.abs(ry) < 1e-3) sy = h;
    } else {
      this.markerNdc.copy(this.markerCam).applyMatrix4(cam.projectionMatrix);
      sx = (this.markerNdc.x * 0.5 + 0.5) * w;
      sy = (-this.markerNdc.y * 0.5 + 0.5) * h;
    }

    const offscreen = behind || sx < pad || sx > w - pad || sy < pad || sy > h - pad;
    let angle = 0;
    if (offscreen) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      let dx = sx - cx;
      let dy = sy - cy;
      if (Math.hypot(dx, dy) < 1e-3) {
        dx = 0;
        dy = 1;
      }
      const maxX = Math.max(1, cx - pad);
      const maxY = Math.max(1, cy - pad);
      const tx = Math.abs(dx) > 1e-4 ? maxX / Math.abs(dx) : Infinity;
      const ty = Math.abs(dy) > 1e-4 ? maxY / Math.abs(dy) : Infinity;
      const scale = Math.min(tx, ty);
      sx = cx + dx * scale;
      sy = cy + dy * scale;
      angle = Math.atan2(dy, dx);
    } else {
      sy = Math.max(pad, sy - 24);
    }
    const hideDist = isIsland ? 14 : 25;
    const hide = !offscreen && (s.flight.orbiting || dist < hideDist);
    const danger = offscreen && (s.dragon.state === 'aim' || s.dragon.state === 'slam');
    this.hud.setMarker(!hide, sx, Math.min(sy, h * 0.78), dist, isKnot, offscreen, angle, danger);
  }

  private calloutNearBird(kind: 'perfect' | 'nearMiss' | 'slip'): void {
    if (!this.engine) return;
    const cam = this.engine.cameraRig.camera;
    this.markerCam.copy(this.session.flight.position).applyMatrix4(cam.matrixWorldInverse);
    if (this.markerCam.z >= 0) {
      this.hud.showCallout(kind, window.innerWidth * 0.5, window.innerHeight * 0.36);
      return;
    }
    this.markerNdc.copy(this.markerCam).applyMatrix4(cam.projectionMatrix);
    const sx = (this.markerNdc.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-this.markerNdc.y * 0.5 + 0.5) * window.innerHeight - 36;
    this.hud.showCallout(kind, sx, Math.max(48, Math.min(window.innerHeight * 0.72, sy)));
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
    this.touch.setCopy(getCopy(s.locale));
    this.audio?.setVolumes(s.volume, s.musicVolume, s.effectsVolume);
  }
}
