import { chime, drum, env, gong, hiss, tone, Voice } from './synth';

export type ScoreAct = 0 | 1 | 2 | 3 | 4;

export interface ScoreDeps {
  readonly ctx: BaseAudioContext;
  readonly music: GainNode;
  readonly echo: GainNode;
  readonly noise: { readonly white: AudioBuffer; readonly pink: AudioBuffer; readonly brown: AudioBuffer };
  readonly root: number;
  readonly scale: readonly number[];
  readonly makeVoice: (gain: number, pan: number, wet: number) => Voice;
}

/** Frasa suling buatan sendiri (tidak meniru lagu gondang ritual). */
const FLUTE_ACT1: readonly (number | -1)[] = [0, -1, 2, -1, 3, -1, -1, 5, 3, -1, 2, -1, 0, -1, -1, -1, 4, -1, 3, -1, 1, -1, -1, 2, 0, -1, -1, -1, -1, -1, -1, -1];
const FLUTE_ACT4: readonly (number | -1)[] = [0, -1, 3, 5, -1, 7, -1, 5, 3, -1, 2, -1, 3, -1, -1, -1, 5, -1, 7, 8, -1, 7, -1, 5, 3, -1, -1, -1, 0, -1, -1, -1];

/**
 * Musik berlapis untuk 4 babak + lapisan Nyala + detak jantung + efek suara baru.
 * Semua dijadwalkan dengan jam AudioContext; perpindahan babak silang 4 detik.
 */
export class ScorePlayer {
  private readonly actBuses: readonly GainNode[];
  private readonly blazeBus: GainNode;
  private readonly silenceBus: GainNode;
  private readonly majorPad: GainNode;
  private act: ScoreAct = 0;
  private blazeOn = false;
  private silenceOn = false;
  private heartbeatOn = false;
  private nextBeat = 0;
  private beat = 0;
  private nextHeart = 0;
  private lastRumble = -100;

  constructor(private readonly deps: ScoreDeps) {
    const { ctx, music, echo, root } = deps;
    this.silenceBus = ctx.createGain();
    this.silenceBus.gain.value = 1;
    this.silenceBus.connect(music);

    const makeBus = (init: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = init;
      g.connect(this.silenceBus);
      return g;
    };
    this.actBuses = [makeBus(0), makeBus(0), makeBus(0), makeBus(0)];
    this.blazeBus = makeBus(0);

    // Akor terbuka mayor hangat untuk Babak 4 (tanpa gendang).
    this.majorPad = ctx.createGain();
    this.majorPad.gain.value = 0.0001;
    const majorFilter = ctx.createBiquadFilter();
    majorFilter.type = 'lowpass';
    majorFilter.frequency.value = 620;
    this.majorPad.connect(majorFilter).connect(this.actBuses[3]!);
    majorFilter.connect(echo);
    for (const [semi, det] of [[0, -4], [7, 3], [12, 0], [16, 4], [19, -3], [26, 2]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = root * Math.pow(2, semi / 12);
      o.detune.value = det;
      g.gain.value = 0.065;
      o.connect(g).connect(this.majorPad);
      o.start();
    }
  }

  setAct(act: ScoreAct): void {
    if (act === this.act) return;
    this.act = act;
    const t = this.deps.ctx.currentTime;
    const tau = 1.3; // ~4 detik perpindahan silang
    this.actBuses.forEach((bus, idx) => {
      const target = act === idx + 1 ? 1 : 0;
      bus.gain.setTargetAtTime(target, t, tau);
    });
    this.majorPad.gain.setTargetAtTime(act === 4 ? 0.85 : 0.0001, t, tau);
  }

  setBlaze(on: boolean): void {
    if (on === this.blazeOn) return;
    this.blazeOn = on;
    this.blazeBus.gain.setTargetAtTime(on ? 0.85 : 0, this.deps.ctx.currentTime, 0.4);
  }

  setSilence(on: boolean): void {
    if (on === this.silenceOn) return;
    this.silenceOn = on;
    this.silenceBus.gain.setTargetAtTime(on ? 0.06 : 1, this.deps.ctx.currentTime, 0.25);
  }

  setHeartbeat(on: boolean): void {
    this.heartbeatOn = on;
  }

  schedule(now: number, playing: boolean, tension: number): void {
    const bpm = this.act === 3 ? 96 : 84;
    const step = 60 / bpm / 2;
    if (this.nextBeat < now || this.nextBeat > now + 2) this.nextBeat = now + 0.06;
    while (this.nextBeat < now + 0.14) {
      this.hit(this.beat, this.nextBeat, playing, tension);
      this.beat = (this.beat + 1) % 32;
      this.nextBeat += step;
    }

    if (this.heartbeatOn && playing) {
      if (this.nextHeart < now || this.nextHeart > now + 2) this.nextHeart = now + 0.08;
      while (this.nextHeart < now + 0.14) {
        this.heartbeatThump(this.nextHeart);
        this.nextHeart += 0.92;
      }
    }
  }

  playGate(step: number): void {
    const { root, scale, makeVoice } = this.deps;
    const idx = Math.min(scale.length - 1, Math.max(0, step));
    const freq = root * 4 * Math.pow(2, scale[idx]! / 12);
    const v = makeVoice(0.42, 0, 0.45);
    chime(v, freq);
    chime({ ...v, gain: v.gain * 0.45, at: v.at + 0.06 }, freq * 1.5);
  }

  playGust(): void {
    const { noise, makeVoice } = this.deps;
    const v = makeVoice(0.95, 0, 0.35);
    hiss(v, noise.pink, 'bandpass', [[0, 180], [0.11, 1400], [0.45, 220]], 0.75, [[0, 0.04], [0.06, 1.5], [0.5, 0.001]]);
    tone({ ...v, gain: v.gain * 0.32 }, 'sine', [[0, 140], [0.35, 55]], [[0, 0.01], [0.06, 0.8], [0.4, 0.001]]);
  }

  playBlaze(): void {
    const { root, scale, noise, makeVoice } = this.deps;
    const v = makeVoice(0.55, 0, 0.55);
    [0, 2, 4, 5].forEach((si, i) => {
      chime({ ...v, gain: v.gain * 0.55, at: v.at + i * 0.06 }, root * 4 * Math.pow(2, scale[si]! / 12));
    });
    hiss({ ...v, gain: v.gain * 0.45 }, noise.pink, 'bandpass', [[0, 600], [0.25, 2400], [0.8, 900]], 1.0, [[0, 0.02], [0.18, 0.9], [0.9, 0.001]]);
  }

  playPerfect(): void {
    const { makeVoice } = this.deps;
    const v = makeVoice(0.65, 0, 0.45);
    chime(v, 1046.5);
    chime({ ...v, gain: v.gain * 0.75, at: v.at + 0.04 }, 1568);
    chime({ ...v, gain: v.gain * 0.55, at: v.at + 0.08 }, 2093);
  }

  playRock(pan: number, dist: number): void {
    const near = 1 / (1 + dist * 0.012);
    const v = this.deps.makeVoice(near * 0.85, pan, 0.25);
    drum(v, this.deps.noise.white, 72, 0.28);
    tone({ ...v, gain: v.gain * 0.4 }, 'triangle', [[0, 160], [0.12, 65]], [[0, 0.8], [0.16, 0.001]]);
  }

  playNearMiss(): void {
    const { noise, makeVoice } = this.deps;
    const v = makeVoice(0.5, 0, 0.3);
    hiss(v, noise.white, 'bandpass', [[0, 900], [0.09, 3200], [0.28, 700]], 1.4, [[0, 0.02], [0.05, 1.1], [0.3, 0.001]]);
  }

  /** Gemuruh geologis rendah 20 detik saat pulau bangkit di Babak 4. */
  playIslandRise(): void {
    const { ctx, noise, makeVoice } = this.deps;
    if (ctx.currentTime - this.lastRumble < 18) return;
    this.lastRumble = ctx.currentTime;
    const v = makeVoice(0.45, 0, 0.45);
    hiss(v, noise.brown, 'lowpass', [[0, 90], [6, 150], [16, 110], [20, 65]], 0.7, [[0, 0.02], [2.5, 1.1], [15, 0.85], [20, 0.001]]);
    tone({ ...v, gain: v.gain * 0.25 }, 'sine', [[0, 48], [10, 56], [20, 44]], [[0, 0.01], [3, 0.9], [16, 0.7], [20, 0.001]]);
  }

  private hit(b: number, at: number, playing: boolean, tension: number): void {
    const { ctx, root, scale, noise } = this.deps;
    const bar = b % 16;
    const d = (out: AudioNode, freq: number, gain: number, damp: number): void => {
      drum({ ctx, out, at, gain }, noise.white, freq, damp);
    };

    // Judul (act === 0): gong lembut tiap 32 ketuk.
    if (!playing || this.act === 0) {
      if (b === 0) gong({ ctx, out: this.deps.music, at, gain: 0.16 }, root, 6);
      return;
    }

    // Babak 1: melodi suling jarang di tangga nada SCALE.
    const f1 = FLUTE_ACT1[b];
    if (f1 !== undefined && f1 >= 0) {
      this.flute(this.actBuses[0]!, at, root * 4 * Math.pow(2, scale[f1]! / 12), 0.72, 0.13);
    }

    // Babak 2: 84 BPM gendang penuh, gong tiap 8 ketuk.
    const b2 = this.actBuses[1]!;
    if (b % 16 === 0) gong({ ctx, out: b2, at, gain: 0.28 }, root, 6);
    if (bar === 0 || bar === 6 || bar === 11) d(b2, root * 1.33, 0.42 + tension * 0.24, 0.42);
    if (bar === 3 || bar === 8 || bar === 13 || bar === 14) d(b2, root * 2, 0.22 + tension * 0.2, 0.22);
    if (b % 2 === 1 && tension > 0.4) d(b2, root * [3, 2.67, 3.56, 4][(b >> 1) % 4]!, 0.11 + tension * 0.1, 0.14);

    // Babak 3: tempo 96, bas berdenyut, gendang tinggi rapat.
    const b3 = this.actBuses[2]!;
    if (b % 16 === 0) gong({ ctx, out: b3, at, gain: 0.3 }, root, 5.5);
    if (bar % 4 === 0 || bar === 10 || bar === 14) d(b3, root * 1.25, 0.46, 0.35);
    if (b % 2 === 0) {
      const bassNote = b % 8 === 6 ? root * Math.pow(2, 3 / 12) : root;
      tone({ ctx, out: b3, at, gain: 0.14 }, 'sawtooth', [[0, bassNote], [0.22, bassNote * 0.98]], [[0, 0.01], [0.02, 0.8], [0.24, 0.001]]);
    }
    if (b % 2 === 1 || bar === 6 || bar === 15) {
      d(b3, root * [3, 3.56, 4, 2.67][b % 4]!, 0.18, 0.11);
    }

    // Babak 4: suling di atas akor terbuka mayor, tanpa gendang.
    const f4 = FLUTE_ACT4[b];
    if (f4 !== undefined && f4 >= 0) {
      this.flute(this.actBuses[3]!, at, root * 4 * Math.pow(2, scale[f4]! / 12), 0.95, 0.15);
    }

    // Lapisan Nyala tertinggi: pulsa nada pentatonik cerah.
    if (this.blazeOn && b % 2 === 0) {
      const s = scale[(b >> 1) % scale.length]!;
      chime({ ctx, out: this.blazeBus, at, gain: 0.12 }, root * 8 * Math.pow(2, s / 12));
    }
  }

  /** Suling bambu buatan: sinus + desah napas + vibrato 5 Hz. */
  private flute(out: AudioNode, at: number, freq: number, dur: number, gain: number): void {
    const { ctx, noise, echo } = this.deps;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);

    const vib = ctx.createOscillator();
    vib.frequency.value = 5;
    const vibGain = ctx.createGain();
    vibGain.gain.value = freq * 0.012;
    vib.connect(vibGain).connect(osc.frequency);

    const g = ctx.createGain();
    env(g.gain, at, [[0, 0.001], [0.08, gain], [dur * 0.72, gain * 0.85], [dur, 0.001]]);

    osc.connect(g).connect(out);
    g.connect(echo);
    hiss({ ctx, out, at, gain: gain * 0.4 }, noise.pink, 'bandpass', [[0, freq * 1.4], [dur, freq * 1.1]], 3.2, [[0, 0.01], [0.08, 0.7], [dur, 0.001]]);

    osc.start(at);
    vib.start(at);
    osc.stop(at + dur + 0.06);
    vib.stop(at + dur + 0.06);
  }

  private heartbeatThump(at: number): void {
    const { ctx, music } = this.deps;
    tone({ ctx, out: music, at, gain: 0.22 }, 'sine', [[0, 62], [0.1, 38]], [[0, 0.001], [0.012, 1], [0.16, 0.001]]);
    tone({ ctx, out: music, at: at + 0.22, gain: 0.14 }, 'sine', [[0, 50], [0.09, 34]], [[0, 0.001], [0.012, 0.9], [0.14, 0.001]]);
  }
}
