import { Vector3 } from 'three';
import { FIREBALL, FLIGHT, SKILLS } from '../config/tuning';
import { waveHeight } from './waves';

export interface Fireball {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly rainTarget: Vector3;
  active: boolean;
  returned: boolean;
  perfect: boolean;
  nearMissed: boolean;
  isRain: boolean;
  rainPhase: 'none' | 'rise' | 'fall';
  rainEta: number;
  age: number;
}

export type FireballHit = 'water' | 'player' | 'guard' | 'dragon' | 'fade';

export class FireballPool {
  readonly items: Fireball[] = Array.from({ length: FIREBALL.pool }, () => ({
    position: new Vector3(),
    velocity: new Vector3(),
    rainTarget: new Vector3(),
    active: false,
    returned: false,
    perfect: false,
    nearMissed: false,
    isRain: false,
    rainPhase: 'none',
    rainEta: 0,
    age: 0,
  }));
  private readonly dir = new Vector3();

  clear(): void {
    for (const f of this.items) {
      f.active = false;
      f.isRain = false;
      f.rainPhase = 'none';
      f.rainEta = 0;
    }
  }

  /** Membidik sedikit di depan pemain supaya terbang lurus tetap berbahaya. */
  spawn(origin: Vector3, player: Vector3, playerVelocity: Vector3): Fireball | null {
    const f = this.items.find((x) => !x.active);
    if (!f) return null;
    f.position.copy(origin);
    const eta = origin.distanceTo(player) / FIREBALL.speed;
    this.dir.copy(player).addScaledVector(playerVelocity, eta * 0.55).sub(origin).normalize();
    f.velocity.copy(this.dir).multiplyScalar(FIREBALL.speed);
    this.init(f);
    return f;
  }

  /** Kipas: 5 bola api menyebar 50 derajat secara mendatar dengan celah yang bisa dilewati. */
  spawnFan(origin: Vector3, player: Vector3, playerVelocity: Vector3): number {
    const eta = origin.distanceTo(player) / FIREBALL.speed;
    this.dir.copy(player).addScaledVector(playerVelocity, eta * 0.45).sub(origin).normalize();
    const baseYaw = Math.atan2(this.dir.x, this.dir.z);
    const pitch = Math.asin(Math.max(-0.8, Math.min(0.8, this.dir.y)));
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const count = FIREBALL.fanCount;
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const f = this.items.find((x) => !x.active);
      if (!f) break;
      const u = count > 1 ? i / (count - 1) - 0.5 : 0;
      const yaw = baseYaw + u * FIREBALL.fanSpread;
      f.position.copy(origin);
      f.velocity.set(Math.sin(yaw) * cp, sp, Math.cos(yaw) * cp).multiplyScalar(FIREBALL.speed);
      this.init(f);
      spawned += 1;
    }
    return spawned;
  }

  /** Hujan api (Babak 3): 8 bola ditembakkan ke atas lalu jatuh di sekitar pemain. */
  spawnRain(origin: Vector3, player: Vector3, rng: () => number): number {
    let spawned = 0;
    for (let i = 0; i < FIREBALL.rainCount; i++) {
      const f = this.items.find((x) => !x.active);
      if (!f) break;
      const a = (i / FIREBALL.rainCount) * Math.PI * 2 + rng() * 0.45;
      const dist = 7 + rng() * FIREBALL.rainRadius;
      f.position.copy(origin);
      f.rainTarget.set(player.x + Math.cos(a) * dist, 0, player.z + Math.sin(a) * dist);
      f.velocity.set((rng() - 0.5) * 14, FIREBALL.rainRiseSpeed + rng() * 8, (rng() - 0.5) * 14);
      this.init(f);
      f.isRain = true;
      f.rainPhase = 'rise';
      f.rainEta = FIREBALL.rainRiseTime + FIREBALL.rainTelegraph;
      spawned += 1;
    }
    return spawned;
  }

  step(
    dt: number, time: number, storm: number, player: Vector3, guarding: boolean, dodging: boolean,
    head: Vector3, onHit: (kind: FireballHit, f: Fireball) => void,
    guardLeft = 0,
    onNearMiss?: (f: Fireball) => void,
  ): void {
    for (const f of this.items) {
      if (!f.active) continue;
      f.age += dt;
      if (f.isRain && !f.returned) {
        this.stepRainBall(f, dt, time, storm, player, guarding, dodging, guardLeft, onHit, onNearMiss);
        continue;
      }

      const goal = f.returned ? head : player;
      const speed = f.returned ? FIREBALL.returnSpeed * (f.perfect ? SKILLS.perfectReturnScale : 1) : FIREBALL.speed;
      this.dir.subVectors(goal, f.position);
      const dist = this.dir.length();
      this.dir.divideScalar(Math.max(dist, 1e-3)).multiplyScalar(speed);
      const homing = f.returned ? 9 : dist > 14 ? FIREBALL.homing : 0;
      f.velocity.lerp(this.dir, 1 - Math.exp(-homing * dt)).setLength(speed);
      f.position.addScaledVector(f.velocity, dt);

      if (f.returned) {
        if (dist < 7) {
          f.active = false;
          onHit('dragon', f);
        }
      } else if (dist < FIREBALL.radius + (guarding ? 3.4 : 1.1)) {
        if (guarding) {
          f.returned = true;
          f.perfect = guardLeft > SKILLS.perfectGuardLeft;
          f.velocity.negate().setLength(FIREBALL.returnSpeed * (f.perfect ? SKILLS.perfectReturnScale : 1));
          onHit('guard', f);
        } else if (!dodging) {
          f.active = false;
          onHit('player', f);
        }
      } else if (!f.nearMissed && dist < SKILLS.nearMissRadius + FIREBALL.radius && dist >= FIREBALL.radius + 1.1) {
        f.nearMissed = true;
        onNearMiss?.(f);
      } else if (f.position.y < waveHeight(f.position.x, f.position.z, time, storm)) {
        f.active = false;
        onHit('water', f);
      }
      if (f.active && (f.age > FIREBALL.life || f.position.y > FLIGHT.ceiling + 60)) {
        f.active = false;
        onHit('fade', f);
      }
    }
  }

  private stepRainBall(
    f: Fireball, dt: number, time: number, storm: number, player: Vector3,
    guarding: boolean, dodging: boolean, guardLeft: number,
    onHit: (kind: FireballHit, f: Fireball) => void,
    onNearMiss?: (f: Fireball) => void,
  ): void {
    f.rainEta = Math.max(0, f.rainEta - dt);
    if (f.rainPhase === 'rise') {
      f.position.addScaledVector(f.velocity, dt);
      f.velocity.y -= 18 * dt;
      if (f.age >= FIREBALL.rainRiseTime) {
        f.rainPhase = 'fall';
        const waterY = waveHeight(f.rainTarget.x, f.rainTarget.z, time, storm);
        f.rainTarget.y = waterY;
        const dropHeight = Math.max(46, f.position.y);
        f.position.set(f.rainTarget.x, dropHeight, f.rainTarget.z);
        f.velocity.set(0, -(dropHeight - waterY) / Math.max(0.2, FIREBALL.rainTelegraph), 0);
      }
      return;
    }
    f.position.addScaledVector(f.velocity, dt);
    const dist = f.position.distanceTo(player);
    if (dist < FIREBALL.radius + (guarding ? 3.4 : 1.1)) {
      if (guarding) {
        f.isRain = false;
        f.rainPhase = 'none';
        f.returned = true;
        f.perfect = guardLeft > SKILLS.perfectGuardLeft;
        f.velocity.set(0, FIREBALL.returnSpeed * 0.6, 0);
        onHit('guard', f);
        return;
      }
      if (!dodging) {
        f.active = false;
        onHit('player', f);
        return;
      }
    } else if (!f.nearMissed && dist < SKILLS.nearMissRadius + FIREBALL.radius && dist >= FIREBALL.radius + 1.1) {
      f.nearMissed = true;
      onNearMiss?.(f);
    }
    if (f.position.y <= waveHeight(f.position.x, f.position.z, time, storm)) {
      f.active = false;
      onHit('water', f);
    }
  }

  private init(f: Fireball): void {
    f.active = true;
    f.returned = false;
    f.perfect = false;
    f.nearMissed = false;
    f.isRain = false;
    f.rainPhase = 'none';
    f.rainEta = 0;
    f.age = 0;
  }
}
