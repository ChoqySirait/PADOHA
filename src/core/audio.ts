import { ScoreAct, ScorePlayer } from './score';
import { chime, drum, explosion, fireWhoosh, gong, hiss, noiseBuffer, reverbBuffer, roar, splash, tone, Voice } from './synth';

export interface Ambience {
  /** Laju burung, m/s */
  speed: number;
  /** Tinggi di atas air, m */
  altitude: number;
  storm: number;
  boost: boolean;
  playing: boolean;
  /** 0 tenang .. 1 pertarungan penuh */
  tension: number;
  /** Laju badan naga dan jaraknya */
  dragonNear: number;
  dragonSpeed: number;
  /** Kederasan hujan 0..1 */
  rain: number;
}

export type Sound =
  | 'roar' | 'growl' | 'shoot' | 'boom' | 'splash' | 'guard' | 'hurt' | 'dash' | 'sweep' | 'bound' | 'bump' | 'flap' | 'thunder' | 'move' | 'select' | 'win'
  | 'gust' | 'blaze' | 'perfect' | 'rock' | 'nearMiss';

const SCALE = [0, 2, 3, 7, 8, 12, 14, 15, 19] as const;
const ROOT = 73.42;

/** Seluruh bunyi disintesis; tidak ada berkas audio yang diunduh. */
export class AudioEngine {
  readonly ctx: BaseAudioContext;
  private readonly master: GainNode;
  private readonly muffleFilter: BiquadFilterNode;
  private readonly sfx: GainNode;
  private readonly world: GainNode;
  private readonly music: GainNode;
  private readonly duckNode: GainNode;
  private readonly echo: GainNode;
  private readonly noise: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer };
  private readonly wind: { low: GainNode; lowF: BiquadFilterNode; high: GainNode; highF: BiquadFilterNode };
  private readonly sea: { deep: GainNode; surf: GainNode; rush: GainNode };
  private readonly rain: { drops: GainNode; body: GainNode };
  private readonly pad: { gain: GainNode; filter: BiquadFilterNode };
  private readonly score: ScorePlayer;
  private tension = 0;
  private playing = false;
  private lastStep = 0;
  private musicVol = 0.8;
  private effectsVol = 1;
  private pauseScale = 1;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 38;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -5;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.09;
    const trim = ctx.createGain();
    trim.gain.value = 0.86;
    this.muffleFilter = ctx.createBiquadFilter();
    this.muffleFilter.type = 'lowpass';
    this.muffleFilter.frequency.value = 20000;
    this.muffleFilter.Q.value = 0.7;
    this.master.connect(this.muffleFilter).connect(rumble).connect(comp).connect(limit).connect(trim).connect(ctx.destination);
    const bus = (g: number): GainNode => {
      const n = ctx.createGain();
      n.gain.value = g;
      n.connect(this.master);
      return n;
    };
    this.sfx = bus(1);
    this.duckNode = bus(1);
    this.world = ctx.createGain();
    this.world.connect(this.duckNode);
    this.music = bus(0.8);
    const conv = ctx.createConvolver();
    conv.buffer = reverbBuffer(ctx, 3.4);
    this.echo = ctx.createGain();
    this.echo.gain.value = 0.55;
    this.echo.connect(conv).connect(this.master);

    this.noise = {
      white: noiseBuffer(ctx, 'white', 3, 1),
      pink: noiseBuffer(ctx, 'pink', 9, 2),
      brown: noiseBuffer(ctx, 'brown', 11, 3),
    };
    const layer = (buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, rate = 1): { gain: GainNode; filter: BiquadFilterNode } => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.playbackRate.value = rate;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      s.connect(filter).connect(gain).connect(this.world);
      s.start();
      return { gain, filter };
    };
    const w1 = layer(this.noise.pink, 'bandpass', 520, 0.55);
    const w2 = layer(this.noise.pink, 'bandpass', 1100, 5.5, 0.83);
    this.wind = { low: w1.gain, lowF: w1.filter, high: w2.gain, highF: w2.filter };
    this.sea = {
      deep: layer(this.noise.brown, 'bandpass', 240, 0.4).gain,
      surf: layer(this.noise.pink, 'bandpass', 1250, 0.4, 0.8).gain,
      rush: layer(this.noise.white, 'bandpass', 3800, 0.35).gain,
    };
    this.rain = {
      drops: layer(this.noise.white, 'bandpass', 5600, 0.35, 1.2).gain,
      body: layer(this.noise.pink, 'bandpass', 1700, 0.3, 1.1).gain,
    };
    // Ombak datang bergelombang: dua LFO berperiode berbeda tidak pernah berulang persis.
    const swell = (target: AudioParam, freq: number, depth: number): void => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
    };
    swell(this.sea.surf.gain, 0.115, 0.26);
    swell(this.sea.surf.gain, 0.071, 0.17);
    swell(this.sea.rush.gain, 0.115, 0.03);
    swell(this.sea.deep.gain, 0.083, 0.09);
    swell(this.wind.lowF.frequency, 0.19, 70);
    swell(this.wind.highF.frequency, 0.27, 190);

    const padGain = ctx.createGain();
    padGain.gain.value = 0;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 380;
    padFilter.Q.value = 1.2;
    this.pad = { gain: padGain, filter: padFilter };
    padFilter.connect(padGain);
    padGain.connect(this.music);
    padGain.connect(this.echo);
    for (const [semi, det, type] of [[0, -5, 'sawtooth'], [0, 6, 'sawtooth'], [7, 3, 'triangle'], [12, -4, 'triangle'], [15, 5, 'sine']] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = ROOT * Math.pow(2, semi / 12);
      o.detune.value = det;
      g.gain.value = type === 'sawtooth' ? 0.1 : 0.13;
      o.connect(g).connect(padFilter);
      o.start();
    }
    swell(padFilter.frequency, 0.05, 120);

    this.score = new ScorePlayer({
      ctx, music: this.music, echo: this.echo, noise: this.noise, root: ROOT, scale: SCALE,
      makeVoice: (gain, pan, wet) => this.voice(gain, pan, wet),
    });
  }

  setAct(act: ScoreAct): void {
    this.score.setAct(act);
  }

  setBlaze(on: boolean): void {
    this.score.setBlaze(on);
  }

  setHeartbeat(on: boolean): void {
    this.score.setHeartbeat(on);
  }

  setMusicSilence(on: boolean): void {
    this.score.setSilence(on);
  }

  playGate(step: number): void {
    this.score.playGate(step);
  }

  playIslandRise(): void {
    this.score.playIslandRise();
  }

  setVolumes(master: number, music: number, effects: number): void {
    this.musicVol = music;
    this.effectsVol = effects;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(master, t, 0.05);
    this.music.gain.setTargetAtTime(music * 0.9 * this.pauseScale, t, 0.05);
    this.sfx.gain.setTargetAtTime(effects, t, 0.05);
    this.world.gain.setTargetAtTime(effects * this.pauseScale, t, 0.05);
  }

  setPaused(paused: boolean): void {
    this.pauseScale = paused ? 0.25 : 1;
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(this.musicVol * 0.9 * this.pauseScale, t, 0.08);
    this.world.gain.setTargetAtTime(this.effectsVol * this.pauseScale, t, 0.08);
  }

  /** Meredam bunyi sesaat saat terluka (low-pass master 700 Hz selama 0,5 detik). */
  muffle(freq = 700, seconds = 0.5): void {
    const t = this.ctx.currentTime;
    this.muffleFilter.frequency.cancelScheduledValues(t);
    this.muffleFilter.frequency.setTargetAtTime(freq, t, 0.02);
    this.muffleFilter.frequency.setTargetAtTime(20000, t + seconds, 0.14);
  }

  ambience(a: Ambience): void {
    const t = this.ctx.currentTime;
    const v = Math.max(0, Math.min(1, (a.speed - 8) / 55));
    const low = a.playing ? 0.3 + v * 1.0 : 0.32;
    this.wind.low.gain.setTargetAtTime(low * (0.8 + a.storm * 0.25), t, 0.18);
    this.wind.lowF.frequency.setTargetAtTime(430 + v * 900, t, 0.2);
    this.wind.high.gain.setTargetAtTime(a.playing ? v * v * 1.3 + 0.10 : 0.12 * a.storm, t, 0.16);
    this.wind.highF.frequency.setTargetAtTime(700 + v * 1500, t, 0.25);
    const close = 1 / (1 + Math.max(0, a.altitude) * 0.045);
    this.sea.deep.gain.setTargetAtTime((0.12 + 0.18 * close) * a.storm, t, 0.3);
    this.sea.surf.gain.setTargetAtTime((0.34 + 0.55 * close) * a.storm, t, 0.3);
    const skim = a.playing && a.altitude < 4.5 ? (1 - a.altitude / 4.5) * (0.15 + v * 0.35) : 0;
    this.sea.rush.gain.setTargetAtTime(0.04 * a.storm + skim * 0.6 + a.dragonNear * Math.min(1, a.dragonSpeed / 8) * 0.1, t, 0.08);
    this.rain.drops.gain.setTargetAtTime(a.rain * 0.20, t, 0.6);
    this.rain.body.gain.setTargetAtTime(a.rain * 0.38, t, 0.6);
    this.tension = a.tension;
    this.playing = a.playing;
    this.pad.gain.gain.setTargetAtTime(a.playing ? 0.24 + a.tension * 0.16 : 0.26, t, 0.8);
    this.pad.filter.frequency.setTargetAtTime(520 + a.tension * 1100, t, 1.2);
    this.schedule(t);
  }

  play(sound: Sound, pan = 0, distance = 0, power = 1): void {
    const near = 1 / (1 + distance * 0.012);
    const n = this.noise;
    const v = this.voice(power * near, pan, sound === 'move' || sound === 'select' ? 0.1 : 0.3 + (1 - near) * 0.6);
    switch (sound) {
      case 'roar':
        this.duck(0.35, 2.2);
        return roar({ ...v, gain: v.gain * 4 }, n.pink, true);
      case 'growl': return roar({ ...v, gain: v.gain * 1.3 }, n.pink, false);
      case 'shoot': return fireWhoosh({ ...v, gain: v.gain * 1.5 }, n.pink, n.brown);
      case 'boom': return explosion({ ...v, gain: v.gain * 1.25 }, n.brown, n.white);
      case 'splash': return splash({ ...v, gain: v.gain * 1.2 }, n.white, n.pink);
      case 'guard':
        chime({ ...v, gain: v.gain * 0.9 }, 880);
        chime({ ...v, gain: v.gain * 0.6, at: v.at + 0.03 }, 1318);
        return hiss({ ...v, gain: v.gain * 0.6 }, n.white, 'bandpass', [[0, 2500], [0.2, 6000]], 1, [[0, 0.8], [0.25, 0.001]]);
      case 'hurt':
        explosion({ ...v, gain: v.gain * 0.7 }, n.brown, n.white);
        return tone({ ...v, gain: v.gain * 0.35 }, 'sawtooth', [[0, 420], [0.35, 95]], [[0, 0.6], [0.4, 0.001]]) && undefined;
      case 'dash':
        return hiss(v, n.pink, 'bandpass', [[0, 500], [0.12, 3200], [0.5, 700]], 0.9, [[0, 0.05], [0.07, 1.7], [0.55, 0.001]]);
      case 'sweep':
        return hiss({ ...v, gain: v.gain * 1.25 }, n.pink, 'bandpass', [[0, 180], [0.22, 900], [0.85, 190]], 0.75, [[0, 0.04], [0.14, 1.6], [0.95, 0.001]]);
      case 'bound':
        this.duck(0.3, 1.8);
        gong({ ...v, gain: v.gain * 0.7 }, ROOT * 1.5, 6.5);
        gong({ ...v, gain: v.gain * 0.45, at: v.at + 0.02 }, ROOT * 4, 3.5);
        return explosion({ ...v, gain: v.gain * 0.35 }, n.brown, n.white);
      case 'win':
        [0, 7, 12, 15, 19].forEach((s, i) => gong({ ...v, gain: v.gain * 0.4, at: v.at + i * 0.32 }, ROOT * 2 * Math.pow(2, s / 12), 5));
        return;
      case 'bump': return drum({ ...v, gain: v.gain * 0.8 }, n.white, 88, 0.35);
      case 'flap':
        return hiss({ ...v, gain: v.gain * 0.16 }, n.pink, 'bandpass', [[0, 260], [0.06, 620], [0.16, 240]], 0.8, [[0, 0.05], [0.05, 1.3], [0.18, 0.001]]);
      case 'thunder':
        this.duck(0.55, 1.6);
        hiss({ ...v, gain: v.gain * 0.5 }, n.white, 'bandpass', [[0, 2600], [0.4, 700]], 0.5, [[0, 0.5], [0.05, 1], [0.6, 0.001]]);
        return hiss(v, n.brown, 'lowpass', [[0, 420], [1.2, 180], [5, 70]], 0.4, [[0, 0.05], [0.12, 2.1], [0.9, 0.9], [1.4, 1.5], [5.2, 0.001]]);
      case 'move': return chime({ ...v, gain: v.gain * 0.10 }, 587);
      case 'select':
        chime({ ...v, gain: v.gain * 0.2 }, 587);
        return chime({ ...v, gain: v.gain * 0.16, at: v.at + 0.07 }, 880);
      case 'gust': return this.score.playGust();
      case 'blaze': return this.score.playBlaze();
      case 'perfect': return this.score.playPerfect();
      case 'rock': return this.score.playRock(pan, distance);
      case 'nearMiss': return this.score.playNearMiss();
    }
  }

  /** Progres lilitan menjadi tangga nada yang naik. */
  winding(progress: number): void {
    const step = Math.floor(progress * SCALE.length);
    if (progress <= 0.01) this.lastStep = 0;
    if (step <= this.lastStep || step >= SCALE.length + 1) return;
    this.lastStep = step;
    chime(this.voice(0.42, 0, 0.5), ROOT * 4 * Math.pow(2, SCALE[Math.min(step, SCALE.length - 1)]! / 12));
  }

  /** Angin dan ombak mereda sejenak supaya bunyi penting terdengar jelas. */
  private duck(depth: number, seconds: number): void {
    const t = this.ctx.currentTime;
    this.duckNode.gain.setTargetAtTime(depth, t, 0.06);
    this.duckNode.gain.setTargetAtTime(1, t + seconds, 0.5);
  }

  private voice(gain: number, pan: number, wet: number): Voice {
    const { ctx } = this;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    p.connect(this.sfx);
    const send = ctx.createGain();
    send.gain.value = wet;
    p.connect(send).connect(this.echo);
    return { ctx, out: p, at: ctx.currentTime + 0.005, gain };
  }

  /** Musik dijadwalkan lewat ScorePlayer memakai jam AudioContext. */
  private schedule(now: number): void {
    this.score.schedule(now, this.playing, this.tension);
  }
}

/** Dibuat setelah ketukan pertama pengguna, sesuai aturan browser. */
export function createLiveAudio(): AudioEngine | null {
  try {
    return typeof AudioContext === 'undefined' ? null : new AudioEngine(new AudioContext({ latencyHint: 'interactive' }));
  } catch {
    return null;
  }
}
