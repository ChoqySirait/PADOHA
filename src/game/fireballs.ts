import { Vector3 } from 'three';
import { FIREBALL, FLIGHT, SKILLS } from '../config/tuning';
import { waveHeight } from './waves';

export interface Fireball {
  readonly position: Vector3;
  readonly velocity: Vector3;
  active: boolean;
  returned: boolean;
  perfect: boolean;
  nearMissed: boolean;
  age: number;
}

export type FireballHit = 'water' | 'player' | 'guard' | 'dragon' | 'fade';

export class FireballPool {
  readonly items: Fireball[] = Array.from({ length: FIREBALL.pool }, () => ({
    position: new Vector3(), velocity: new Vector3(), active: false, returned: false, perfect: false, nearMissed: false, age: 0,
  }));
  private readonly dir = new Vector3();

  clear(): void {
    for (const f of this.items) f.active = false;
  }

  /** Membidik sedikit di depan pemain supaya terbang lurus tetap berbahaya. */
  spawn(origin: Vector3, player: Vector3, playerVelocity: Vector3): Fireball | null {
    const f = this.items.find((x) => !x.active);
    if (!f) return null;
    f.position.copy(origin);
    const eta = origin.distanceTo(player) / FIREBALL.speed;
    this.dir.copy(player).addScaledVector(playerVelocity, eta * 0.55).sub(origin).normalize();
    f.velocity.copy(this.dir).multiplyScalar(FIREBALL.speed);
    f.active = true;
    f.returned = false;
    f.perfect = false;
    f.nearMissed = false;
    f.age = 0;
    return f;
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
}
