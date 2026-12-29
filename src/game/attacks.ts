import { Vector3 } from 'three';
import { ATTACKS, DRAGON, FLIGHT, RAGE } from '../config/tuning';
import { DragonMotion } from './dragon-motion';
import { Flight } from './flight';
import { waveHeight } from './waves';

export type AttackKind = 'fire' | 'quake' | 'tail' | 'vortex';

export interface QuakeState {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  hit: boolean;
}

export interface TailState {
  phase: 'idle' | 'telegraph' | 'sweep';
  clock: number;
  waitClock: number;
  baseAngle: number;
  angle: number;
  blend: number;
  hit: boolean;
  nearMissed: boolean;
}

export interface VortexState {
  phase: 'idle' | 'telegraph' | 'active';
  clock: number;
  x: number;
  z: number;
  hit: boolean;
}

export interface AttackEvents {
  hint(kind: Exclude<AttackKind, 'fire'>): void;
  quakeImpact(x: number, z: number): void;
  tailSweep(at: Vector3): void;
  vortexStart(at: Vector3): void;
  playerHit(source?: Vector3): void;
  tailNearMiss?(): void;
}

const SEQ_0: readonly AttackKind[] = ['fire', 'fire', 'quake'];
const SEQ_1: readonly AttackKind[] = ['fire', 'tail', 'quake'];
const SEQ_2: readonly AttackKind[] = ['fire', 'vortex', 'tail', 'quake'];

const smoothstep = (x: number): number => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

function bodyRadiusAt(u: number): number {
  return 4.3 * Math.pow(Math.min(1, u * 9 + 0.5), 0.8) * Math.pow(1 - u, 0.55) + 0.05;
}

/**
 * Mengelola urutan serangan dan tiga serangan lanjutan (gempa, sapuan ekor, pusaran).
 * Logika murni: tanpa DOM, tanpa renderer, tanpa Math.random, tanpa alokasi di loop.
 */
export class AttackManager {
  readonly quake: QuakeState = { active: false, x: 0, z: 0, radius: 0, hit: false };
  readonly tail: TailState = { phase: 'idle', clock: 0, waitClock: 0, baseAngle: 0, angle: 0, blend: 0, hit: false, nearMissed: false };
  readonly vortex: VortexState = { phase: 'idle', clock: 0, x: 0, z: 0, hit: false };
  current: AttackKind = 'fire';
  allowVortex = true;
  telegraphScale = 1;

  private seqIndex = 0;
  private lastBound = 0;
  private waitingForFireEnd = false;
  private sawFireActive = false;
  private waitingForQuakeSlam = false;
  private readonly tmp = new Vector3();
  private readonly tailGoal = new Vector3();

  constructor(private readonly events: AttackEvents) {}

  clear(dragon: DragonMotion): void {
    this.quake.active = false;
    this.quake.radius = 0;
    this.quake.hit = false;
    this.tail.phase = 'idle';
    this.tail.clock = 0;
    this.tail.waitClock = 0;
    this.tail.hit = false;
    this.vortex.phase = 'idle';
    this.vortex.clock = 0;
    this.vortex.hit = false;
    this.seqIndex = 0;
    this.lastBound = 0;
    this.waitingForFireEnd = false;
    this.sawFireActive = false;
    this.waitingForQuakeSlam = false;
    this.current = SEQ_0[0]!;
    dragon.allowRise = true;
    dragon.riseMode = 'fire';
  }

  onSlamImpact(origin: Vector3): void {
    this.quake.active = true;
    this.quake.x = origin.x;
    this.quake.z = origin.z;
    this.quake.radius = 2;
    this.quake.hit = false;
    this.waitingForQuakeSlam = false;
    this.events.quakeImpact(origin.x, origin.z);
  }

  step(
    dt: number,
    time: number,
    storm: number,
    boundCount: number,
    dragon: DragonMotion,
    flight: Flight,
    dodging: boolean,
  ): void {
    if (boundCount !== this.lastBound) {
      this.lastBound = boundCount;
      this.seqIndex = 0;
      this.selectSlot(dragon, flight, boundCount);
    }

    this.stepQuakeWave(dt, flight, dodging);
    switch (this.current) {
      case 'fire':
        this.stepFire(dragon, flight, boundCount);
        break;
      case 'quake':
        this.stepQuake(dragon, flight, boundCount);
        break;
      case 'tail':
        this.stepTail(dt, dragon, flight, dodging, boundCount);
        break;
      case 'vortex':
        this.stepVortex(dt, time, storm, dragon, flight, dodging, boundCount);
        break;
    }
  }

  /**
   * Menekuk ekor ke arah sapuan. Dipanggil tepat setelah DragonMotion.step dan sebelum titik ikat dihitung,
   * supaya cincin, tabrakan, dan gambar memakai bentuk badan yang sama.
   */
  bendTail(dt: number, dragon: DragonMotion): void {
    const left = ATTACKS.tailDuration - this.tail.clock;
    const want = this.tail.phase === 'sweep' && left > ATTACKS.tailBlend ? 1 : 0;
    const rate = dt / ATTACKS.tailBlend;
    this.tail.blend += Math.max(-rate, Math.min(rate, want - this.tail.blend));
    if (this.tail.blend <= 0) return;
    const w = smoothstep(this.tail.blend);
    const base = dragon.points[ATTACKS.tailBase]!;
    const dx = Math.cos(this.tail.angle);
    const dz = Math.sin(this.tail.angle);
    for (let i = 1; i < ATTACKS.tailCount && ATTACKS.tailBase + i < DRAGON.segments; i++) {
      const f = i / (ATTACKS.tailCount - 1);
      const lift = base.y + (ATTACKS.tailHeight - base.y) * smoothstep(f * 2.2);
      this.tailGoal.set(base.x + dx * f * ATTACKS.tailLength, lift, base.z + dz * f * ATTACKS.tailLength);
      dragon.points[ATTACKS.tailBase + i]!.lerp(this.tailGoal, w);
    }
  }

  private sequenceFor(boundCount: number): readonly AttackKind[] {
    if (this.allowVortex && boundCount >= 2) return SEQ_2;
    if (boundCount >= 1) return SEQ_1;
    return SEQ_0;
  }

  private advance(dragon: DragonMotion, flight: Flight, boundCount: number): void {
    const seq = this.sequenceFor(boundCount);
    this.seqIndex = (this.seqIndex + 1) % seq.length;
    this.selectSlot(dragon, flight, boundCount);
  }

  private selectSlot(dragon: DragonMotion, flight: Flight, boundCount: number): void {
    const seq = this.sequenceFor(boundCount);
    this.current = seq[this.seqIndex % seq.length]!;
    this.waitingForFireEnd = false;
    this.sawFireActive = false;
    this.waitingForQuakeSlam = false;
    this.tail.waitClock = 0;
    this.tail.phase = 'idle';
    this.vortex.phase = 'idle';
    this.vortex.clock = 0;

    if (this.current === 'fire') {
      dragon.riseMode = 'fire';
      dragon.allowRise = true;
      this.waitingForFireEnd = true;
    } else if (this.current === 'quake') {
      dragon.riseMode = 'quake';
      dragon.allowRise = true;
      this.waitingForQuakeSlam = true;
    } else if (this.current === 'tail') {
      dragon.allowRise = false;
    } else if (this.current === 'vortex') {
      if (!this.allowVortex || boundCount < 2) {
        this.advance(dragon, flight, boundCount);
        return;
      }
      dragon.allowRise = false;
      this.spawnVortex(flight);
    }
  }

  private stepFire(dragon: DragonMotion, flight: Flight, boundCount: number): void {
    dragon.riseMode = 'fire';
    dragon.allowRise = true;
    if (dragon.state === 'rise' || dragon.state === 'aim' || dragon.state === 'fire' || dragon.state === 'hold' || dragon.state === 'stun') {
      this.sawFireActive = true;
    } else if (this.waitingForFireEnd && this.sawFireActive && (dragon.state === 'sink' || dragon.state === 'swim')) {
      this.advance(dragon, flight, boundCount);
    }
  }

  private stepQuake(dragon: DragonMotion, flight: Flight, boundCount: number): void {
    if (this.waitingForQuakeSlam) {
      dragon.riseMode = 'quake';
      dragon.allowRise = true;
      if (dragon.state === 'rise' || dragon.state === 'hold' || dragon.state === 'slam') {
        if (dragon.state === 'slam') this.events.hint('quake');
      }
      // Kalau naga terlanjur stun sebelum sempat slam, pindah ke serangan berikutnya.
      if (dragon.state === 'stun') {
        this.waitingForQuakeSlam = false;
        this.advance(dragon, flight, boundCount);
      }
      return;
    }

    if (!this.quake.active) this.advance(dragon, flight, boundCount);
  }

  /** Cincin gempa terus melebar sampai habis walaupun giliran serangan sudah berganti. */
  private stepQuakeWave(dt: number, flight: Flight, dodging: boolean): void {
    if (!this.quake.active) return;
    this.quake.radius += ATTACKS.quakeSpeed * dt;
    if (!this.quake.hit && !dodging) {
      const dist = Math.hypot(flight.position.x - this.quake.x, flight.position.z - this.quake.z);
      if (Math.abs(dist - this.quake.radius) < ATTACKS.quakeBand && flight.altitude < ATTACKS.quakeHeight) {
        this.quake.hit = true;
        this.tmp.set(this.quake.x, flight.position.y - 2, this.quake.z);
        this.events.playerHit(this.tmp);
      }
    }
    if (this.quake.radius >= ATTACKS.quakeMaxRadius) this.quake.active = false;
  }

  private stepTail(dt: number, dragon: DragonMotion, flight: Flight, dodging: boolean, boundCount: number): void {
    dragon.allowRise = false;
    const base = dragon.points[ATTACKS.tailBase]!;
    if (this.tail.phase === 'idle') {
      this.tail.waitClock += dt;
      if (dragon.state === 'swim' && flight.position.distanceTo(base) <= ATTACKS.tailRange) {
        this.tail.phase = 'telegraph';
        this.tail.clock = 0;
        this.tail.hit = false;
        this.tail.nearMissed = false;
        this.tail.baseAngle = Math.atan2(flight.position.z - base.z, flight.position.x - base.x) - ATTACKS.tailSweep * 0.5;
        this.tail.angle = this.tail.baseAngle;
        this.events.hint('tail');
      } else if (this.tail.waitClock >= ATTACKS.tailWaitMax) {
        this.advance(dragon, flight, boundCount);
      }
      return;
    }

    this.tail.clock += dt;
    const rageScale = Math.pow(1 - RAGE.telegraphDropPerBind, boundCount) * this.telegraphScale;
    const tailTele = Math.max(RAGE.minTelegraph, ATTACKS.tailTelegraph * rageScale);
    if (this.tail.phase === 'telegraph') {
      if (this.tail.clock >= tailTele) {
        this.tail.phase = 'sweep';
        this.tail.clock = 0;
        this.events.tailSweep(base);
      }
      return;
    }

    const dur = ATTACKS.tailDuration;
    this.tail.angle = this.tail.baseAngle + smoothstep(this.tail.clock / dur) * ATTACKS.tailSweep;
    const count = ATTACKS.tailCount;

    if (!this.tail.hit && !dodging && this.tail.blend > 0.5) {
      for (let i = 0; i < count; i++) {
        const idx = ATTACKS.tailBase + i;
        if (idx >= DRAGON.segments) break;
        const r = bodyRadiusAt(idx / (DRAGON.segments - 1)) + ATTACKS.tailHitPad;
        const d = flight.position.distanceTo(dragon.points[idx]!);
        if (d < r) {
          this.tail.hit = true;
          this.events.playerHit(dragon.points[idx]!);
          break;
        }
        if (!this.tail.nearMissed && d < r + 4) {
          this.tail.nearMissed = true;
          this.events.tailNearMiss?.();
        }
      }
    }

    if (this.tail.clock >= dur) {
      this.tail.phase = 'idle';
      this.advance(dragon, flight, boundCount);
    }
  }

  private spawnVortex(flight: Flight): void {
    this.tmp.copy(flight.forward).setY(0);
    if (this.tmp.lengthSq() < 1e-4) this.tmp.set(0, 0, -1);
    this.tmp.normalize();
    let vx = flight.position.x + this.tmp.x * ATTACKS.vortexAhead;
    let vz = flight.position.z + this.tmp.z * ATTACKS.vortexAhead;
    const dx = vx - FLIGHT.arenaX;
    const dz = vz - FLIGHT.arenaZ;
    const maxR = FLIGHT.arenaRadius - 30;
    const d = Math.hypot(dx, dz);
    if (d > maxR) {
      vx = FLIGHT.arenaX + (dx / d) * maxR;
      vz = FLIGHT.arenaZ + (dz / d) * maxR;
    }
    this.vortex.x = vx;
    this.vortex.z = vz;
    this.vortex.phase = 'telegraph';
    this.vortex.clock = 0;
    this.vortex.hit = false;
    this.events.hint('vortex');
    this.tmp.set(vx, 0, vz);
    this.events.vortexStart(this.tmp);
  }

  private stepVortex(
    dt: number,
    time: number,
    storm: number,
    dragon: DragonMotion,
    flight: Flight,
    dodging: boolean,
    boundCount: number,
  ): void {
    dragon.allowRise = false;
    this.vortex.clock += dt;
    const rageScale = Math.pow(1 - RAGE.telegraphDropPerBind, boundCount) * this.telegraphScale;
    const vortexTele = Math.max(RAGE.minTelegraph, ATTACKS.vortexTelegraph * rageScale);
    if (this.vortex.phase === 'telegraph') {
      if (this.vortex.clock >= vortexTele) {
        this.vortex.phase = 'active';
        this.vortex.clock = 0;
      }
      return;
    }

    const dx = this.vortex.x - flight.position.x;
    const dz = this.vortex.z - flight.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < ATTACKS.vortexRadius && dist > 1e-3) {
      const k = 1 - dist / ATTACKS.vortexRadius;
      const pull = ATTACKS.vortexPull * k * dt;
      flight.position.x += (dx / dist) * pull;
      flight.position.z += (dz / dist) * pull;
      flight.position.y -= ATTACKS.vortexDown * k * dt;
      const floor = waveHeight(flight.position.x, flight.position.z, time, storm) + FLIGHT.floor;
      if (flight.position.y < floor) flight.position.y = floor;
    }
    if (!this.vortex.hit && !dodging && dist < ATTACKS.vortexHitRadius && flight.altitude < ATTACKS.vortexHitHeight) {
      this.vortex.hit = true;
      this.tmp.set(this.vortex.x, flight.position.y, this.vortex.z);
      this.events.playerHit(this.tmp);
    }
    if (this.vortex.clock >= ATTACKS.vortexDuration) {
      this.vortex.phase = 'idle';
      this.advance(dragon, flight, boundCount);
    }
  }
}
