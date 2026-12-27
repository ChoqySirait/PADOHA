import { createRng } from './rng';

export type NoiseColor = 'white' | 'pink' | 'brown';

export function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor, seconds: number, seed: number): AudioBuffer {
  const rng = createRng(seed);
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let a = 0;
    let b = 0;
    let c = 0;
    for (let i = 0; i < len; i++) {
      const w = rng() * 2 - 1;
      if (color === 'white') d[i] = w * 0.5;
      else if (color === 'pink') {
        a = 0.99765 * a + w * 0.099046;
        b = 0.963 * b + w * 0.2965164;
        c = 0.57 * c + w * 1.0526913;
        d[i] = (a + b + c + w * 0.1848) * 0.14;
      } else {
        a = (a + 0.02 * w) / 1.02;
        d[i] = a * 3.2;
      }
    }
    // Sambungan loop dihaluskan supaya tidak berdetak.
    const fade = Math.floor(ctx.sampleRate * 0.25);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i]! * Math.sqrt(1 - k) + d[i]! * Math.sqrt(k);
    }
    d.copyWithin(0, fade);
  }
  return buf;
}

/** Gema kaldera: ekor panjang yang makin gelap. */
export function reverbBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rng = createRng(3);
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const cut = 0.55 * Math.pow(1 - t, 2) + 0.03;
      lp += ((rng() * 2 - 1) - lp) * cut;
      d[i] = lp * Math.pow(1 - t, 2.6) * Math.min(1, i / 400);
    }
  }
  return buf;
}

export interface Voice {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;
  readonly at: number;
  readonly gain: number;
}

export function env(p: AudioParam, at: number, points: readonly (readonly [number, number])[]): void {
  p.setValueAtTime(Math.max(points[0]![1], 1e-4), at + points[0]![0]);
  for (let i = 1; i < points.length; i++) p.exponentialRampToValueAtTime(Math.max(points[i]![1], 1e-4), at + points[i]![0]);
}

export function tone(v: Voice, type: OscillatorType, freq: readonly (readonly [number, number])[], amp: readonly (readonly [number, number])[], detune = 0): OscillatorNode {
  const o = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  o.type = type;
  o.detune.value = detune;
  env(o.frequency, v.at, freq);
  env(g.gain, v.at, amp.map(([t, a]) => [t, a * v.gain] as const));
  o.connect(g).connect(v.out);
  const end = v.at + amp[amp.length - 1]![0] + 0.05;
  o.start(v.at);
  o.stop(end);
  return o;
}

export function hiss(
  v: Voice, buf: AudioBuffer, filter: BiquadFilterType, freq: readonly (readonly [number, number])[], q: number,
  amp: readonly (readonly [number, number])[], rate = 1,
): void {
  const s = v.ctx.createBufferSource();
  const f = v.ctx.createBiquadFilter();
  const g = v.ctx.createGain();
  s.buffer = buf;
  s.loop = true;
  s.playbackRate.value = rate;
  f.type = filter;
  f.Q.value = q;
  env(f.frequency, v.at, freq);
  env(g.gain, v.at, amp.map(([t, a]) => [t, a * v.gain] as const));
  s.connect(f).connect(g).connect(v.out);
  s.start(v.at, (v.at * 7.31) % (buf.duration * 0.8));
  s.stop(v.at + amp[amp.length - 1]![0] + 0.05);
}

/** Raungan: beberapa gergaji serak melewati rongga formant yang bergerak, plus napas. */
export function roar(v: Voice, pink: AudioBuffer, long: boolean): void {
  const { ctx, at } = v;
  const d = long ? 2.9 : 1.5;
  const sum = ctx.createGain();
  const drive = ctx.createWaveShaper();
  const curve = new Float32Array(512);
  for (let i = 0; i < 512; i++) curve[i] = Math.tanh(((i / 256) - 1) * 3.2);
  drive.curve = curve;
  const out = ctx.createGain();
  env(out.gain, at, [[0, 0.001], [0.16, v.gain], [d * 0.55, v.gain * 0.8], [d, 0.001]]);
  const formants: readonly (readonly [number, number, number])[] = [[260, 520, 3.5], [680, 1150, 4.5], [1600, 2300, 5]];
  formants.forEach(([a, b, q], i) => {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    env(f.frequency, at, [[0, a], [d * 0.3, b], [d, a * 0.7]]);
    const g = ctx.createGain();
    g.gain.value = [1.3, 1.25, 0.75][i]!;
    drive.connect(f).connect(g).connect(out);
  });
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 170;
  const lowGain = ctx.createGain();
  lowGain.gain.value = 0.55;
  drive.connect(low).connect(lowGain).connect(out);
  sum.connect(drive);
  out.connect(v.out);
  const growl = ctx.createOscillator();
  const growlDepth = ctx.createGain();
  growl.frequency.setValueAtTime(23, at);
  growl.frequency.linearRampToValueAtTime(34, at + d * 0.4);
  growl.frequency.linearRampToValueAtTime(15, at + d);
  growlDepth.gain.value = 17;
  growl.connect(growlDepth);
  growl.start(at);
  growl.stop(at + d + 0.1);
  for (const [mul, det] of [[1, 0], [1.006, 9], [0.5, -6], [1.498, 4]] as const) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = det;
    env(o.frequency, at, [[0, 62 * mul], [d * 0.22, 128 * mul], [d * 0.6, 96 * mul], [d, 44 * mul]]);
    growlDepth.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.26;
    o.connect(g).connect(sum);
    o.start(at);
    o.stop(at + d + 0.1);
  }
  hiss({ ctx, out: sum, at, gain: 1 }, pink, 'bandpass', [[0, 500], [d * 0.3, 1500], [d, 400]], 0.8, [[0, 0.01], [0.2, 0.9], [d, 0.01]]);
}

export function explosion(v: Voice, brown: AudioBuffer, white: AudioBuffer): void {
  tone(v, 'sine', [[0, 120], [0.12, 52], [0.9, 26]], [[0, 1.3], [0.2, 0.9], [1.1, 0.001]]);
  hiss(v, brown, 'lowpass', [[0, 2600], [0.25, 600], [1.8, 90]], 0.5, [[0, 1.7], [0.18, 1.0], [2.0, 0.001]], 1.4);
  hiss(v, white, 'bandpass', [[0, 3200], [0.3, 900]], 0.6, [[0, 0.7], [0.3, 0.001]]);
}

export function fireWhoosh(v: Voice, pink: AudioBuffer, brown: AudioBuffer): void {
  hiss(v, pink, 'bandpass', [[0, 260], [0.14, 1250], [1.1, 240]], 0.8, [[0, 0.02], [0.09, 1.6], [0.4, 0.6], [1.2, 0.001]]);
  hiss(v, brown, 'lowpass', [[0, 300], [1.0, 120]], 0.4, [[0, 1.2], [0.9, 0.001]]);
}

export function splash(v: Voice, white: AudioBuffer, pink: AudioBuffer): void {
  hiss(v, white, 'bandpass', [[0, 900], [0.1, 3400], [1.3, 1500]], 0.5, [[0, 0.05], [0.05, 0.8], [0.35, 0.32], [1.6, 0.001]]);
  hiss(v, pink, 'lowpass', [[0, 900], [0.7, 240]], 0.5, [[0, 1.4], [0.8, 0.001]]);
}

/** Gong: parsial tak harmonik dengan luruh berbeda. */
export function gong(v: Voice, base: number, long = 5): void {
  const parts: readonly (readonly [number, number, number])[] = [
    [1, 1, 1], [1.503, 0.42, 0.72], [2.01, 0.55, 0.62], [2.74, 0.34, 0.44], [3.76, 0.2, 0.3], [5.12, 0.13, 0.18], [6.63, 0.07, 0.1],
  ];
  for (const [m, a, d] of parts) {
    tone(v, 'sine', [[0, base * m * 1.012], [0.25, base * m]], [[0, 0.001], [0.008 + 0.02 / m, a * 0.42], [long * d, 0.001]], (m * 13) % 5);
  }
}

export function chime(v: Voice, freq: number): void {
  tone(v, 'sine', [[0, freq]], [[0, 0.001], [0.006, 0.4], [1.1, 0.001]]);
  tone(v, 'sine', [[0, freq * 2.76]], [[0, 0.001], [0.004, 0.16], [0.4, 0.001]]);
  tone(v, 'triangle', [[0, freq * 0.5]], [[0, 0.001], [0.01, 0.12], [0.6, 0.001]]);
}

/** Gendang bernada: badan sinus dengan nada turun cepat dan pukulan kulit. */
export function drum(v: Voice, white: AudioBuffer, freq: number, damp: number): void {
  tone(v, 'sine', [[0, freq * 1.7], [0.035, freq * 1.05], [damp, freq]], [[0, 0.001], [0.004, 0.95], [damp, 0.001]]);
  tone(v, 'triangle', [[0, freq * 2.3], [0.05, freq * 1.6]], [[0, 0.24], [damp * 0.4, 0.001]]);
  hiss(v, white, 'bandpass', [[0, 1900], [0.05, 700]], 0.9, [[0, 0.32], [0.05, 0.001]]);
}
