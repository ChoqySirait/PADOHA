/** Seluruh angka rasa permainan. Ubah di sini, bukan di logika. */
export const FLIGHT = {
  cruise: 26, boost: 46, accel: 40, brake: 26,
  yawRate: 1.92, pitchRate: 1.4, maxPitch: 1.2, maxRoll: 1.05, inputDamp: 9,
  dashSpeed: 90, dashTime: 0.28, dashCooldown: 1.2,
  windMax: 100, windBoost: 22, windRegen: 10, windSkim: 30, skimHeight: 2.6,
  floor: 1.1, ceiling: 95,
  arenaX: 0, arenaZ: -115, arenaRadius: 235,
  guardTime: 0.32, guardCooldown: 0.6, invulnerable: 1.2,
} as const;

export const ORBIT = { reach: 10, offset: 5, speed: 30, turnRate: 4.2, halfLength: 12, minGap: 0.5 } as const;

export const DRAGON = {
  segments: 128, spacing: 1.55,
  ringX: 0, ringZ: -150, ringRadius: 95, archLength: 62, archHeight: 13.5, archOffset: -2.5,
  neck: 34, swimSpeed: 9, boundSlow: 1.4, holdSpeed: 0.8,
  swimMin: 3, riseTime: 1.9, aimTime: 1.0, shotGap: 0.6, holdTime: 3.2, sinkTime: 1.7, stunTime: 4.2,
} as const;

export const FIREBALL = {
  pool: 24, speed: 40, homing: 0.55, radius: 1.7, life: 7, returnSpeed: 85,
  fanCount: 5, fanSpread: (50 * Math.PI) / 180,
  rainCount: 8, rainTelegraph: 1.1, rainRiseTime: 0.65, rainRiseSpeed: 42, rainRadius: 34,
} as const;

export const RAGE = {
  telegraphDropPerBind: 0.08,
  minTelegraph: 0.7,
  swimDropPerBind: 0.15,
  resistProgress: 0.55,
  boringLimit: 7,
  chaseDist: 150,
  maxChaseSpeedScale: 3,
} as const;

export const ATTACKS = {
  slamTelegraph: 0.9,
  slamDrop: 0.5,
  quakeHold: 0.35,
  quakeSpeed: 34,
  quakeMaxRadius: 160,
  quakeBand: 3,
  quakeHeight: 6,
  tailBase: 102,
  tailCount: 26,
  tailRange: 55,
  tailTelegraph: 1.2,
  tailDuration: 1.3,
  tailLength: 40,
  tailHeight: 5,
  tailSweep: (140 * Math.PI) / 180,
  tailBlend: 0.4,
  tailHitPad: 1.6,
  tailWaitMax: 6,
  vortexAhead: 70,
  vortexTelegraph: 1.0,
  vortexDuration: 6.0,
  vortexRadius: 70,
  vortexPull: 14,
  vortexDown: 4,
  vortexHitRadius: 7,
  vortexHitHeight: 6,
} as const;

/** Empat ruas potensial ikat: leher atas, leher bawah, lengkung pertama, dan lengkung kedua. */
export const KNOT_SEGMENTS = [17, 61, 108, 8] as const;
/** Lilitan yang dibutuhkan ikatan pertama, kedua, dan ketiga. */
export const KNOT_TURNS = [2, 3, 4] as const;
export const MAX_FEATHERS = 5;

export const SKILLS = {
  perfectGuardLeft: 0.18,
  perfectReturnScale: 1.5,
  perfectStunScale: 1.5,
  perfectSlowSeconds: 0.2,
  gustWindCost: 35,
  gustCooldown: 6,
  gustRadius: 30,
  gustDuration: 0.35,
  gustLift: 9,
  blazeMax: 100,
  blazeDuration: 7,
  blazeSpeedScale: 1.25,
  blazeWindMult: 2,
  blazePerfectGuard: 25,
  blazeNormalGuard: 12,
  blazeNearMiss: 8,
  blazeBind: 30,
  blazeSkimPerSec: 2,
  nearMissRadius: 4,
} as const;

export const GEYSER = {
  pool: 2,
  cooldownMin: 7,
  cooldownMax: 11,
  aheadMin: 35,
  aheadMax: 55,
  lateralMax: 18,
  rockClearance: 14,
  archClearance: 14,
  arenaMargin: 16,
  minSeparation: 16,
  spawnAttempts: 6,
  telegraph: 1.3,
  minTelegraph: 0.7,
  eruptDuration: 1.6,
  coreRadius: 5,
  coreHeight: 45,
  thermalRadius: 16,
  thermalLift: 16,
  thermalWind: 40,
  autopilotAvoidRadius: 9,
} as const;
