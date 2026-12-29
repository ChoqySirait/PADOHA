import { Vector3 } from 'three';
import { FLIGHT, ORBIT } from '../config/tuning';
import { ControlState } from '../core/input';
import { waveHeight } from './waves';

/** Titik ikat terdekat; diisi sesi permainan setiap langkah. */
export interface OrbitTarget {
  readonly center: Vector3;
  readonly axis: Vector3;
  readonly velocity: Vector3;
  radius: number;
  halfLength?: number;
  active: boolean;
}

export interface OrbitAssist {
  reachBonus: number;
  pull: number;
  turnRate: number;
}

const DEFAULT_ASSIST: OrbitAssist = { reachBonus: 0, pull: 0.22, turnRate: ORBIT.turnRate };

const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const approach = (v: number, to: number, step: number): number =>
  v < to ? Math.min(to, v + step) : Math.max(to, v - step);

/** Model terbang murni: tanpa DOM, tanpa renderer. */
export class Flight {
  readonly position = new Vector3();
  readonly previous = new Vector3();
  readonly forward = new Vector3(0, 0, -1);
  yaw = 0;
  pitch = 0;
  roll = 0;
  speed: number = FLIGHT.cruise;
  wind: number = FLIGHT.windMax;
  dashLeft = 0;
  dashWait = 0;
  guardLeft = 0;
  guardWait = 0;
  altitude = 10;
  boosting = false;
  skimming = false;
  orbiting = false;

  private sx = 0;
  private sy = 0;
  private kbLeft = 0;
  private kbSpeed = 0;
  private readonly kbDir = new Vector3();
  private levelLeft = 0;
  private readonly radial = new Vector3();
  private readonly tangent = new Vector3();
  private readonly desired = new Vector3();

  reset(x: number, y: number, z: number, yaw: number): void {
    this.position.set(x, y, z);
    this.previous.copy(this.position);
    this.yaw = yaw;
    this.pitch = this.roll = this.sx = this.sy = 0;
    this.speed = FLIGHT.cruise;
    this.wind = FLIGHT.windMax;
    this.dashLeft = this.dashWait = this.guardLeft = this.guardWait = 0;
    this.kbLeft = this.kbSpeed = this.levelLeft = 0;
    this.boosting = this.skimming = this.orbiting = false;
    this.updateForward();
  }

  get dashing(): boolean {
    return this.dashLeft > 0;
  }

  get guarding(): boolean {
    return this.guardLeft > 0;
  }

  /** Terpental menjauhi sumber luka selama sesaat. */
  knockback(source: Vector3, speed = 12, duration = 0.25): void {
    this.kbDir.subVectors(this.position, source);
    if (this.kbDir.lengthSq() < 1e-4) this.kbDir.copy(this.forward).negate();
    this.kbDir.normalize();
    this.kbSpeed = speed;
    this.kbLeft = duration;
  }

  /** Mengarahkan burung kembali mendatar (pitch -> 0) setelah ikatan mengunci. */
  levelOut(duration = 0.5): void {
    this.levelLeft = Math.max(this.levelLeft, duration);
  }

  step(
    dt: number,
    input: ControlState,
    time: number,
    storm: number,
    orbit: OrbitTarget | null,
    assist: OrbitAssist = DEFAULT_ASSIST,
    speedScale = 1,
  ): void {
    this.previous.copy(this.position);
    this.sx += (input.x - this.sx) * damp(FLIGHT.inputDamp, dt);
    this.sy += (input.y - this.sy) * damp(FLIGHT.inputDamp, dt);

    this.dashWait = Math.max(0, this.dashWait - dt);
    this.guardWait = Math.max(0, this.guardWait - dt);
    if (input.dash && this.dashWait === 0) {
      this.dashLeft = FLIGHT.dashTime;
      this.dashWait = FLIGHT.dashCooldown;
    }
    if (input.guard && this.guardWait === 0) {
      this.guardLeft = FLIGHT.guardTime;
      this.guardWait = FLIGHT.guardCooldown;
    }
    this.guardLeft = Math.max(0, this.guardLeft - dt);

    this.boosting = input.boost && this.wind > 0;
    this.orbiting = this.boosting && !this.dashing && this.canOrbit(orbit, assist);

    if (this.orbiting && orbit) this.steerOrbit(dt, orbit, assist);
    else this.steerFree(dt);
    this.steerInsideArena(dt);

    const water = waveHeight(this.position.x, this.position.z, time, storm);
    this.altitude = this.position.y - water;
    if (this.altitude < 5 && this.pitch < 0 && !this.orbiting) {
      this.pitch += (0 - this.pitch) * damp(7 * (1 - this.altitude / 5) + 1, dt);
    }
    this.updateForward();

    const goal = (this.orbiting ? ORBIT.speed : this.boosting ? FLIGHT.boost : FLIGHT.cruise - this.pitch * 7) * speedScale;
    this.speed = approach(this.speed, goal, (goal > this.speed ? FLIGHT.accel : FLIGHT.brake) * dt);

    // Lesat dihitung dari sisa waktu agar jaraknya sama di semua laju frame.
    const dashDt = Math.min(dt, this.dashLeft);
    this.dashLeft -= dashDt;
    if (this.dashLeft < 1e-6) this.dashLeft = 0;
    this.position.addScaledVector(this.forward, FLIGHT.dashSpeed * dashDt + this.speed * (dt - dashDt));
    if (this.kbLeft > 0) {
      const kdt = Math.min(dt, this.kbLeft);
      this.kbLeft -= kdt;
      this.position.addScaledVector(this.kbDir, this.kbSpeed * kdt);
    }
    if (this.levelLeft > 0) {
      this.levelLeft = Math.max(0, this.levelLeft - dt);
      this.pitch += (0 - this.pitch) * damp(8, dt);
    }
    if (this.orbiting && orbit) this.position.addScaledVector(orbit.velocity, dt);

    const floor = waveHeight(this.position.x, this.position.z, time + dt, storm) + FLIGHT.floor;
    if (this.position.y < floor) this.position.y = floor;
    if (this.position.y > FLIGHT.ceiling) this.position.y = FLIGHT.ceiling;

    this.skimming = this.altitude < FLIGHT.skimHeight;
    const regen = this.skimming ? FLIGHT.windSkim : FLIGHT.windRegen;
    const use = this.boosting && !this.orbiting ? FLIGHT.windBoost : 0;
    this.wind = Math.max(0, Math.min(FLIGHT.windMax, this.wind + ((use > 0 ? (this.skimming ? regen : 0) : regen) - use) * dt));
  }

  private canOrbit(orbit: OrbitTarget | null, assist: OrbitAssist): boolean {
    if (!orbit?.active) return false;
    this.radial.subVectors(this.position, orbit.center);
    const along = this.radial.dot(orbit.axis);
    this.radial.addScaledVector(orbit.axis, -along);
    const r = this.radial.length();
    const half = orbit.halfLength ?? ORBIT.halfLength;
    return Math.abs(along) < half && r > orbit.radius && r < orbit.radius + ORBIT.reach + assist.reachBonus;
  }

  /** Bantuan orbit: pemain cukup menahan boost, melepasnya langsung membebaskan burung. */
  private steerOrbit(dt: number, orbit: OrbitTarget, assist: OrbitAssist): void {
    const along = this.desired.subVectors(this.position, orbit.center).dot(orbit.axis);
    const r = this.radial.length();
    this.radial.divideScalar(Math.max(r, 1e-4));
    this.tangent.crossVectors(orbit.axis, this.radial).normalize();
    if (this.tangent.dot(this.forward) < 0) this.tangent.negate();
    const pull = (orbit.radius + ORBIT.offset - r) * assist.pull;
    this.desired
      .copy(this.tangent)
      .addScaledVector(this.radial, Math.max(-0.8, Math.min(0.8, pull)))
      .addScaledVector(orbit.axis, Math.max(-0.4, Math.min(0.4, -along * 0.08)))
      .normalize();
    const angle = Math.acos(Math.max(-1, Math.min(1, this.desired.dot(this.forward))));
    const k = angle > 1e-4 ? Math.min(1, (assist.turnRate * dt) / angle) : 1;
    this.forward.lerp(this.desired, k).normalize();
    this.pitch = Math.asin(Math.max(-1, Math.min(1, this.forward.y)));
    if (Math.abs(this.forward.y) < 0.995) this.yaw = Math.atan2(this.forward.x, -this.forward.z);
    this.roll += (Math.sign(this.tangent.dot(this.desired)) * 0.6 - this.roll) * damp(5, dt);
  }

  private steerFree(dt: number): void {
    const agile = this.boosting ? 0.8 : 1;
    this.yaw += this.sx * FLIGHT.yawRate * agile * dt;
    this.pitch += this.sy * FLIGHT.pitchRate * agile * dt;
    if (Math.abs(this.sy) < 0.05) this.pitch += (0 - this.pitch) * damp(0.9, dt);
    this.pitch = Math.max(-FLIGHT.maxPitch, Math.min(FLIGHT.maxPitch, this.pitch));
    this.roll += (this.sx * FLIGHT.maxRoll - this.roll) * damp(6, dt);
  }

  /** Batas dunia membelokkan burung perlahan, bukan tembok. */
  private steerInsideArena(dt: number): void {
    const dx = this.position.x - FLIGHT.arenaX;
    const dz = this.position.z - FLIGHT.arenaZ;
    const over = Math.hypot(dx, dz) - FLIGHT.arenaRadius;
    if (over > 0) {
      const home = Math.atan2(-dx, dz);
      const diff = Math.atan2(Math.sin(home - this.yaw), Math.cos(home - this.yaw));
      this.yaw += diff * damp(Math.min(3, 0.6 + over * 0.05), dt);
    }
    if (this.position.y > FLIGHT.ceiling - 15 && this.pitch > 0) this.pitch *= 1 - damp(3, dt);
  }

  private updateForward(): void {
    const c = Math.cos(this.pitch);
    this.forward.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
  }
}
