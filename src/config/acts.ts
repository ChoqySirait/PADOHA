import type { MoodName } from '../render/moods';

export type ActId = 1 | 2 | 3 | 4;
export type Difficulty = 'relaxed' | 'normal' | 'wrath';

export interface KnotSpec {
  readonly segment: number;
  readonly turns: number;
  readonly halfLength: number;
}

export interface GateSpec {
  readonly kind: 'fixed' | 'skim' | 'dragonArch';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
}

export interface DifficultyConfig {
  readonly feathers: number;
  readonly telegraphScale: number;
  readonly orbitReachBonus: number;
  readonly orbitPull: number;
  readonly orbitTurnRate: number;
}

export interface ActConfig {
  readonly id: ActId;
  readonly mood: MoodName;
  readonly moodSeconds: number;
  readonly storm: number;
  readonly allowRise: boolean;
  readonly attacksEnabled: boolean;
  readonly allowVortex: boolean;
  readonly knots: readonly KnotSpec[];
  readonly swimSpeedScale: number;
  readonly aimTime: number;
  readonly hasHornFinale: boolean;
}

export const ACT_ORDER: readonly ActId[] = [1, 2, 3, 4];

export const DIFFICULTIES: Readonly<Record<Difficulty, DifficultyConfig>> = {
  relaxed: { feathers: 8, telegraphScale: 1.4, orbitReachBonus: 3, orbitPull: 0.34, orbitTurnRate: 5.2 },
  normal: { feathers: 5, telegraphScale: 1.0, orbitReachBonus: 0, orbitPull: 0.22, orbitTurnRate: 4.2 },
  wrath: { feathers: 3, telegraphScale: 0.8, orbitReachBonus: 0, orbitPull: 0.22, orbitTurnRate: 4.2 },
};

export const GATE_RADIUS = 7;
export const GATE_WIND_BONUS = 25;
export const ACT1_SILENCE_SECONDS = 2.0;
export const ACT1_EMERGE_SECONDS = 3.5;
export const HORN_TARGET_OFFSET_Y = 9;
export const HORN_TARGET_RADIUS = 7;
export const ACT4_RISE_DURATION = 20;
export const ACT4_DURATION = 40;
export const ACT4_MAX_DURATION = 110;
export const ACT4_AFTER_ALL_LIT = 4;
export const LANTERN_RADIUS = 13;
export const RETRY_FADE_SECONDS = 0.6;
export const ACT_BANNER_SECONDS = 3.0;

/**
 * Tujuh gerbang cahaya Babak 1:
 * dua lurus (yang pertama menembus gerbang batu alam), satu tinggi, dua rendah 3 m di atas air, satu di antara dua batu karang
 * ([-62, 18] dan [-78, 6]), dan satu melintasi lengkung badan naga.
 */
export const ACT1_GATES: readonly GateSpec[] = [
  { kind: 'fixed', x: -16, y: 14, z: -18, yaw: 0 },
  { kind: 'fixed', x: -12, y: 15, z: -72, yaw: 0.1 },
  { kind: 'fixed', x: 12, y: 34, z: -118, yaw: 0.5 },
  { kind: 'skim', x: 48, y: 3.0, z: -90, yaw: 2.3 },
  { kind: 'skim', x: -14, y: 3.0, z: -22, yaw: 2.5 },
  { kind: 'fixed', x: -72, y: 14, z: 11, yaw: 1.2 },
  { kind: 'dragonArch', x: 0, y: 14, z: -150, yaw: 0 },
];

export const ACTS: Readonly<Record<ActId, ActConfig>> = {
  1: {
    id: 1,
    mood: 'turun',
    moodSeconds: 4,
    storm: 0.75,
    allowRise: false,
    attacksEnabled: false,
    allowVortex: false,
    knots: [],
    swimSpeedScale: 1.0,
    aimTime: 1.0,
    hasHornFinale: false,
  },
  2: {
    id: 2,
    mood: 'badai',
    moodSeconds: 12,
    storm: 2.1,
    allowRise: true,
    attacksEnabled: true,
    allowVortex: false,
    knots: [
      { segment: 17, turns: 2, halfLength: 12 },
      { segment: 61, turns: 3, halfLength: 12 },
      { segment: 108, turns: 3, halfLength: 12 },
    ],
    swimSpeedScale: 1.0,
    aimTime: 1.0,
    hasHornFinale: false,
  },
  3: {
    id: 3,
    mood: 'kaldera',
    moodSeconds: 12,
    storm: 1.6,
    allowRise: true,
    attacksEnabled: true,
    allowVortex: true,
    knots: [
      { segment: 8, turns: 2, halfLength: 6 },
      { segment: 18, turns: 2, halfLength: 6 },
      { segment: 61, turns: 3, halfLength: 12 },
      { segment: 108, turns: 3, halfLength: 12 },
    ],
    swimSpeedScale: 1.18,
    aimTime: 0.9,
    hasHornFinale: true,
  },
  4: {
    id: 4,
    mood: 'daratan',
    moodSeconds: 14,
    storm: 0.6,
    allowRise: false,
    attacksEnabled: false,
    allowVortex: false,
    knots: [],
    swimSpeedScale: 0.4,
    aimTime: 1.0,
    hasHornFinale: false,
  },
};
