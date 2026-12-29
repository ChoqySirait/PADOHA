import { Color, Vector3 } from 'three';
import { SharedUniforms } from './atmosphere';

export type MoodName = 'turun' | 'badai' | 'kaldera' | 'daratan';

type Rgb = readonly [number, number, number];

export interface Mood {
  readonly zenith: Rgb;
  readonly mid: Rgb;
  readonly haze: Rgb;
  readonly horizon: Rgb;
  /** Pengali cahaya matahari terhadap senja (1,1,1) */
  readonly sun: Rgb;
  /** Pengali cahaya langit terhadap senja */
  readonly ambient: Rgb;
  /** Tinggi matahari (komponen y arah) */
  readonly sunHeight: number;
  readonly fog: number;
  readonly magma: number;
  readonly rain: number;
  /** Tambahan tutupan awan */
  readonly cloud: number;
  /** Ombak dasar babak ini, untuk Session.stormGoal */
  readonly storm: number;
}

/** 'turun' harus tetap sama persis dengan senja asli. */
export const MOODS: Readonly<Record<MoodName, Mood>> = {
  turun: {
    zenith: [0.018, 0.035, 0.075], mid: [0.10, 0.115, 0.17], haze: [0.13, 0.125, 0.165], horizon: [0.62, 0.27, 0.13],
    sun: [1, 1, 1], ambient: [1, 1, 1], sunHeight: 0.085, fog: 0.0017, magma: 0, rain: 0, cloud: 0, storm: 1.1,
  },
  badai: {
    zenith: [0.020, 0.032, 0.046], mid: [0.060, 0.082, 0.100], haze: [0.105, 0.135, 0.150], horizon: [0.215, 0.240, 0.235],
    sun: [0.20, 0.44, 0.92], ambient: [0.80, 0.96, 1.05], sunHeight: 0.17, fog: 0.0036, magma: 0, rain: 1, cloud: 0.24, storm: 2.1,
  },
  kaldera: {
    zenith: [0.005, 0.006, 0.016], mid: [0.020, 0.017, 0.036], haze: [0.060, 0.028, 0.030], horizon: [0.300, 0.075, 0.028],
    sun: [0.17, 0.09, 0.07], ambient: [0.36, 0.31, 0.44], sunHeight: 0.06, fog: 0.0024, magma: 1, rain: 0.12, cloud: 0.10, storm: 1.6,
  },
  daratan: {
    zenith: [0.105, 0.220, 0.430], mid: [0.360, 0.420, 0.540], haze: [0.560, 0.500, 0.500], horizon: [1.050, 0.640, 0.400],
    sun: [1.05, 1.35, 1.75], ambient: [1.75, 1.65, 1.55], sunHeight: 0.24, fog: 0.0013, magma: 0, rain: 0, cloud: -0.14, storm: 0.6,
  },
};

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Memindahkan suasana secara halus dengan mengubah uniform bersama. */
export class MoodBlender {
  rain = 0;
  private from: Mood = MOODS.turun;
  private to: Mood = MOODS.turun;
  private t = 1;
  private seconds = 1;
  private readonly flat = new Vector3(0.28, 0, -1).normalize();

  constructor(private readonly u: SharedUniforms) {
    this.apply(1);
  }

  set(name: MoodName, seconds: number): void {
    const next = MOODS[name];
    if (next === this.to) return;
    // Mulai dari nilai yang sedang tampil supaya perpindahan di tengah jalan tidak melompat.
    this.from = this.snapshot();
    this.to = next;
    this.seconds = Math.max(0.01, seconds);
    this.t = 0;
  }

  update(dt: number): void {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / this.seconds);
    this.apply(this.t * this.t * (3 - 2 * this.t));
  }

  private apply(k: number): void {
    const { from: a, to: b, u } = this;
    const set = (c: Color, x: Rgb, y: Rgb): void => {
      c.setRGB(mix(x[0], y[0], k), mix(x[1], y[1], k), mix(x[2], y[2], k));
    };
    set(u.uZenith.value, a.zenith, b.zenith);
    set(u.uMid.value, a.mid, b.mid);
    set(u.uHaze.value, a.haze, b.haze);
    set(u.uHorizon.value, a.horizon, b.horizon);
    set(u.uSunTint.value, a.sun, b.sun);
    set(u.uAmbTint.value, a.ambient, b.ambient);
    u.uFogDensity.value = mix(a.fog, b.fog, k);
    u.uMagma.value = mix(a.magma, b.magma, k);
    u.uCloud.value = mix(a.cloud, b.cloud, k);
    this.rain = mix(a.rain, b.rain, k);
    u.uSunDir.value.copy(this.flat).setY(mix(a.sunHeight, b.sunHeight, k)).normalize();
  }

  private snapshot(): Mood {
    const { u } = this;
    const rgb = (c: Color): Rgb => [c.r, c.g, c.b];
    const y = u.uSunDir.value.y;
    return {
      zenith: rgb(u.uZenith.value), mid: rgb(u.uMid.value), haze: rgb(u.uHaze.value), horizon: rgb(u.uHorizon.value),
      sun: rgb(u.uSunTint.value), ambient: rgb(u.uAmbTint.value), sunHeight: y / Math.sqrt(Math.max(1e-6, 1 - y * y)),
      fog: u.uFogDensity.value, magma: u.uMagma.value, rain: this.rain, cloud: u.uCloud.value, storm: 1,
    };
  }
}
