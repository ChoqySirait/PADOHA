import { Vector3 } from 'three';
import { FLIGHT, GEYSER } from '../config/tuning';
import { ARCH, ROCKS } from '../config/world';
import { Flight } from './flight';

export type GeyserPhase = 'idle' | 'telegraph' | 'erupt';

export interface GeyserSlot {
  phase: GeyserPhase;
  x: number;
  z: number;
  clock: number;
  telegraphDuration: number;
  grow: number;
  hit: boolean;
}

export interface GeyserEvents {
  telegraph(at: Vector3): void;
  erupt(at: Vector3): void;
  playerHit(source: Vector3): void;
}

/**
 * Mengelola kolam 2 semburan magma di Babak 3:
 * inti melukai, tepi udara panas mengangkat dan mengisi Angin.
 * Logika murni tanpa DOM, renderer, Math.random, atau alokasi di loop.
 */
export class GeyserManager {
  readonly items: readonly GeyserSlot[];
  telegraphScale = 1;

  private cooldown = 0;
  private started = false;
  private liftVel = 0;
  private readonly tmp = new Vector3();
  private readonly fwd = new Vector3();
  private readonly right = new Vector3();

  constructor(private readonly events: GeyserEvents) {
    const pool: GeyserSlot[] = [];
    for (let i = 0; i < GEYSER.pool; i++) {
      pool.push({
        phase: 'idle',
        x: 0,
        z: 0,
        clock: 0,
        telegraphDuration: GEYSER.telegraph,
        grow: 0,
        hit: false,
      });
    }
    this.items = pool;
  }

  clear(): void {
    for (const slot of this.items) {
      slot.phase = 'idle';
      slot.x = 0;
      slot.z = 0;
      slot.clock = 0;
      slot.telegraphDuration = GEYSER.telegraph;
      slot.grow = 0;
      slot.hit = false;
    }
    this.cooldown = 0;
    this.started = false;
    this.liftVel = 0;
  }

  step(
    dt: number,
    enabled: boolean,
    vortexActive: boolean,
    flight: Flight,
    dodging: boolean,
    rng: () => number,
  ): void {
    if (enabled) {
      if (!this.started) {
        this.started = true;
        this.cooldown = GEYSER.cooldownMin + rng() * (GEYSER.cooldownMax - GEYSER.cooldownMin);
      }
      if (!vortexActive) {
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          this.cooldown = GEYSER.cooldownMin + rng() * (GEYSER.cooldownMax - GEYSER.cooldownMin);
          this.trySpawn(flight, rng);
        }
      }
    }

    let inThermal = false;
    for (const slot of this.items) {
      if (slot.phase === 'idle') continue;
      slot.clock += dt;
      if (slot.phase === 'telegraph') {
        slot.grow = Math.min(1, slot.clock / Math.max(0.001, slot.telegraphDuration));
        if (slot.clock >= slot.telegraphDuration) {
          slot.phase = 'erupt';
          slot.clock = 0;
          slot.grow = 1;
          slot.hit = false;
          this.tmp.set(slot.x, 4, slot.z);
          this.events.erupt(this.tmp);
        }
        continue;
      }

      slot.grow = 1;
      const dist = Math.hypot(flight.position.x - slot.x, flight.position.z - slot.z);
      if (dist < GEYSER.coreRadius && flight.altitude < GEYSER.coreHeight) {
        if (!slot.hit && !dodging) {
          slot.hit = true;
          this.tmp.set(slot.x, flight.position.y, slot.z);
          this.events.playerHit(this.tmp);
        }
      } else if (dist >= GEYSER.coreRadius && dist <= GEYSER.thermalRadius) {
        inThermal = true;
        flight.wind = Math.min(FLIGHT.windMax, flight.wind + GEYSER.thermalWind * dt);
      }

      if (slot.clock >= GEYSER.eruptDuration) {
        slot.phase = 'idle';
        slot.clock = 0;
        slot.grow = 0;
        slot.hit = false;
      }
    }

    const goalLift = inThermal ? GEYSER.thermalLift : 0;
    this.liftVel += (goalLift - this.liftVel) * (1 - Math.exp(-(inThermal ? 6 : 5) * dt));
    if (this.liftVel > 0.05) {
      flight.position.y = Math.min(FLIGHT.ceiling, flight.position.y + this.liftVel * dt);
    }
  }

  private trySpawn(flight: Flight, rng: () => number): void {
    let target: GeyserSlot | null = null;
    for (const slot of this.items) {
      if (slot.phase === 'idle') {
        target = slot;
        break;
      }
    }
    if (!target) return;

    this.fwd.set(flight.forward.x, 0, flight.forward.z);
    if (this.fwd.lengthSq() < 1e-4) {
      this.fwd.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw));
    } else {
      this.fwd.normalize();
    }
    this.right.set(-this.fwd.z, 0, this.fwd.x);

    for (let attempt = 0; attempt < GEYSER.spawnAttempts; attempt++) {
      const ahead = GEYSER.aheadMin + rng() * (GEYSER.aheadMax - GEYSER.aheadMin);
      const side = (rng() * 2 - 1) * GEYSER.lateralMax;
      const x = flight.position.x + this.fwd.x * ahead + this.right.x * side;
      const z = flight.position.z + this.fwd.z * ahead + this.right.z * side;
      if (!this.isValidPosition(x, z, target)) continue;

      target.phase = 'telegraph';
      target.x = x;
      target.z = z;
      target.clock = 0;
      target.telegraphDuration = Math.max(GEYSER.minTelegraph, GEYSER.telegraph * this.telegraphScale);
      target.grow = 0;
      target.hit = false;
      this.tmp.set(x, 0, z);
      this.events.telegraph(this.tmp);
      return;
    }
  }

  private isValidPosition(x: number, z: number, ignore: GeyserSlot): boolean {
    if (Math.hypot(x - FLIGHT.arenaX, z - FLIGHT.arenaZ) > FLIGHT.arenaRadius - GEYSER.arenaMargin) {
      return false;
    }
    for (const rock of ROCKS) {
      if (Math.hypot(x - rock[0], z - rock[1]) < rock[2] + GEYSER.rockClearance) {
        return false;
      }
    }
    for (const stone of ARCH) {
      if (Math.hypot(x - stone[0], z - stone[2]) < stone[3] + GEYSER.archClearance) {
        return false;
      }
    }
    for (const slot of this.items) {
      if (slot === ignore || slot.phase === 'idle') continue;
      if (Math.hypot(x - slot.x, z - slot.z) < GEYSER.minSeparation) {
        return false;
      }
    }
    return true;
  }
}
