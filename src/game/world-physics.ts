import { Vector3 } from 'three';
import { ARCH, ISLAND, ROCKS } from '../config/world';
import { DragonMotion } from './dragon-motion';

interface RockPair {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly mx: number;
  readonly mz: number;
  readonly len: number;
  readonly halfWidth: number;
  readonly maxHeight: number;
  cooldown: number;
}

export function bodyRadiusAt(u: number): number {
  return 4.3 * Math.pow(Math.min(1, u * 9 + 0.5), 0.8) * Math.pow(1 - u, 0.55) + 0.05;
}

/** Tabrakan batu karang, pulau, badan naga, serta deteksi celah "Nyaris!". */
export class WorldPhysics {
  private bumpAt = 0;
  private archCooldown = 0;
  private readonly tmp = new Vector3();
  private readonly pairs: RockPair[] = [];

  constructor() {
    for (let i = 0; i < ROCKS.length; i++) {
      for (let j = i + 1; j < ROCKS.length; j++) {
        const a = ROCKS[i]!;
        const b = ROCKS[j]!;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (d < 40 && d > 1) {
          this.pairs.push({
            ax: a[0], az: a[1], bx: b[0], bz: b[1],
            mx: (a[0] + b[0]) * 0.5, mz: (a[1] + b[1]) * 0.5,
            len: d,
            halfWidth: d * 0.5 - Math.min(a[2], b[2]) * 0.5,
            maxHeight: Math.min(a[3], b[3]),
            cooldown: 0,
          });
        }
      }
    }
  }

  reset(): void {
    this.bumpAt = 0;
    this.archCooldown = 0;
    for (const pair of this.pairs) pair.cooldown = 0;
  }

  collide(
    p: Vector3,
    velocity: Vector3,
    dragon: DragonMotion,
    islandRise: number,
    time: number,
    onDragonBump: (at: Vector3) => void,
    onRockBump: (at: Vector3) => void,
  ): void {
    for (const [x, z, r, h] of ROCKS) {
      if (p.y > h + 1) continue;
      const reach = r * (1.15 - 0.6 * Math.max(0, p.y / h)) + 1.1;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d >= reach || d < 1e-3) continue;
      p.x += (dx / d) * (reach - d);
      p.z += (dz / d) * (reach - d);
      if (time > this.bumpAt && (velocity.x * dx + velocity.z * dz) / d < -12) {
        this.bumpAt = time + 0.6;
        onRockBump(p);
      }
    }

    for (let i = 1; i < ARCH.length; i++) {
      const a = ARCH[i - 1]!;
      const b = ARCH[i]!;
      const ux = b[0] - a[0];
      const uy = b[1] - a[1];
      const uz = b[2] - a[2];
      const k = Math.max(0, Math.min(1, ((p.x - a[0]) * ux + (p.y - a[1]) * uy + (p.z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)));
      this.tmp.set(p.x - a[0] - ux * k, p.y - a[1] - uy * k, p.z - a[2] - uz * k);
      const d = this.tmp.length();
      const reach = a[3] + (b[3] - a[3]) * k + 1.0;
      if (d >= reach || d < 1e-3) continue;
      p.addScaledVector(this.tmp.divideScalar(d), reach - d);
      if (time > this.bumpAt && velocity.dot(this.tmp) < -12) {
        this.bumpAt = time + 0.6;
        onRockBump(p);
      }
    }

    if (islandRise > 0.05) {
      const dx = p.x - ISLAND.x;
      const dz = p.z - ISLAND.z;
      const d = Math.hypot(dx, dz);
      const k = islandRise * islandRise * (3 - 2 * islandRise);
      const topY = ISLAND.height - ISLAND.depth * (1 - k) - 1;
      if (d < ISLAND.radius && topY > 0) {
        const groundY = Math.max(0, (1 - d / ISLAND.radius) * ISLAND.height - ISLAND.depth * (1 - k) - 1);
        const minY = groundY + 2.4;
        if (p.y < minY) p.y = minY;
      }
    }

    const pts = dragon.points;
    this.tmp.copy(pts[0]!).addScaledVector(dragon.look, 6).sub(p).negate();
    const snout = this.tmp.length();
    if (snout < 5) p.addScaledVector(this.tmp.divideScalar(Math.max(snout, 1e-3)), 5 - snout);
    for (let i = 0; i < pts.length; i++) {
      const min = (i < 4 ? 5 : bodyRadiusAt(i / (pts.length - 1))) + 0.9;
      this.tmp.subVectors(p, pts[i]!);
      const d = this.tmp.length();
      if (d >= min) continue;
      p.addScaledVector(this.tmp.divideScalar(Math.max(d, 1e-3)), min - d);
      if (velocity.dot(this.tmp) < -12 && time > this.bumpAt) {
        this.bumpAt = time + 0.6;
        onDragonBump(p);
      }
      return;
    }
  }

  /** Mendeteksi terbang menembus celah batu karang atau tepat di bawah lengkung badan naga. */
  checkNearMiss(dt: number, p: Vector3, dragon: DragonMotion, speed = 99): 'gap' | 'arch' | null {
    if (this.archCooldown > 0) this.archCooldown = Math.max(0, this.archCooldown - dt);
    for (const pair of this.pairs) {
      if (pair.cooldown > 0) {
        pair.cooldown = Math.max(0, pair.cooldown - dt);
        continue;
      }
      if (p.y < 1 || p.y > pair.maxHeight) continue;
      const vx = pair.bx - pair.ax;
      const vz = pair.bz - pair.az;
      const px = p.x - pair.mx;
      const pz = p.z - pair.mz;
      const along = Math.abs((px * vx + pz * vz) / pair.len);
      const perp = Math.abs((px * -vz + pz * vx) / pair.len);
      if (speed > 30 && along < Math.max(5, pair.halfWidth) && perp < 6) {
        pair.cooldown = 9;
        return 'gap';
      }
    }

    if (this.archCooldown <= 0 && speed > 30) {
      const pts = dragon.points;
      for (let i = 14; i <= Math.min(115, pts.length - 1); i += 2) {
        const seg = pts[i]!;
        const gap = seg.y - p.y;
        if (gap > 0.5 && gap < 5 && Math.hypot(p.x - seg.x, p.z - seg.z) < 3.5) {
          this.archCooldown = 9;
          return 'arch';
        }
      }
    }
    return null;
  }
}
