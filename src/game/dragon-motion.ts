import { Vector3 } from 'three';
import { ATTACKS, DRAGON, RAGE } from '../config/tuning';

export type DragonState = 'pose' | 'swim' | 'rise' | 'aim' | 'fire' | 'hold' | 'slam' | 'stun' | 'sink' | 'calm';

export interface DragonEvents {
  shoot(origin: Vector3, target: Vector3): void;
  enter(state: DragonState): void;
  slamImpact?(at: Vector3): void;
}

const TAU = Math.PI * 2;
const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/**
 * Tubuh meluncur sepanjang lintasan melengkung keluar-masuk air (gerak ular laut),
 * sedangkan leher terangkat dan mengikuti pemain saat menyerang.
 */
export class DragonMotion {
  readonly points: Vector3[] = Array.from({ length: DRAGON.segments }, () => new Vector3());
  readonly prevPoints: Vector3[] = Array.from({ length: DRAGON.segments }, () => new Vector3());
  readonly look = new Vector3(0, 0, 1);
  readonly prevLook = new Vector3(0, 0, 1);
  readonly mouth = new Vector3();
  state: DragonState = 'pose';
  /** 0 berenang .. 1 leher terangkat penuh */
  lift = 1;
  jaw = 0.25;
  /** Bara di mulut, 0..1 */
  charge = 0;
  bound = 0;
  speed = 0;
  /** Lilitan yang sedang berjalan menahan laju badan, 0..1. */
  grip = 0;
  allowRise = true;
  riseMode: 'fire' | 'quake' = 'fire';
  swimSpeedScale = 1;
  chaseScale = 1;
  telegraphScale = 1;
  aimTimeOverride: number | null = null;
  noShootRise = false;
  finalStagger = false;
  calmSink = 0;
  singleFireCycle = false;
  boundMask: readonly boolean[] = [];

  private s = DRAGON.ringRadius * Math.PI * 0.62;
  private time = 0;
  private clock = 0;
  private shots = 0;
  private droop = 0;
  private swayPhase = 0;
  private stagger = 0;
  private stunDuration: number = DRAGON.stunTime;
  private recoil = 0;
  private flinchTimer = 0;
  private readonly flinchDir = new Vector3();
  private tremorSeg = -1;
  private tremorTimer = 0;
  private slamLift = 0;
  private slamDip = 0;
  private slammed = false;
  private readonly anchor = new Vector3();
  private readonly toTarget = new Vector3(0, 0, 1);
  private readonly bez = Array.from({ length: 4 }, () => new Vector3());
  private readonly neck = Array.from({ length: DRAGON.neck + 1 }, () => new Vector3());
  private readonly fine = Array.from({ length: 65 }, () => new Vector3());
  private readonly tmp = new Vector3();

  constructor(private readonly events: DragonEvents) {}

  setState(next: DragonState): void {
    this.state = next;
    this.clock = 0;
    this.shots = 0;
    if (next === 'slam') this.slammed = false;
    this.events.enter(next);
  }

  /** Menyimpan posisi ruas sebelumnya untuk interpolasi layar 120/144 Hz. */
  snapshot(): void {
    for (let i = 0; i < this.points.length; i++) {
      this.prevPoints[i]!.copy(this.points[i]!);
    }
    this.prevLook.copy(this.look);
  }

  /** Dipakai saat bola api yang dipantulkan mengenai kepala. */
  stun(durationScale = 1): void {
    if (this.lift > 0.5 && this.state !== 'calm') {
      this.stunDuration = DRAGON.stunTime * durationScale;
      this.setState('stun');
    }
  }

  /** Kepala tersentak menjauh saat bola api pantulan mengenai kepala. */
  flinch(incomingVelocity: Vector3): void {
    this.flinchDir.copy(incomingVelocity).setY(0.3);
    if (this.flinchDir.lengthSq() > 1e-4) this.flinchDir.normalize();
    this.flinchTimer = 0.45;
  }

  /** Getaran kecil di ruas yang hampir terikat (progres >= 0,55). */
  triggerTremor(segment: number, seconds = 0.75): void {
    this.tremorSeg = segment;
    this.tremorTimer = seconds;
  }

  /** Memaksa naga menyembul jika sedang berenang (mencegah momen kosong). */
  forceRise(): void {
    if (this.state === 'swim' && this.allowRise) this.setState('rise');
  }

  get exposed(): boolean {
    return this.state === 'stun' || this.state === 'hold';
  }

  step(dt: number, target: Vector3): void {
    this.time += dt;
    this.clock += dt;
    this.think(target);

    const still = this.state === 'pose'
      ? 0
      : this.lift > 0.3 || this.state === 'rise' || this.finalStagger
        ? DRAGON.holdSpeed
        : (DRAGON.swimSpeed * this.swimSpeedScale * this.chaseScale - this.bound * DRAGON.boundSlow) * (1 - 0.75 * this.grip);
    this.speed += (still - this.speed) * (1 - Math.exp(-1.6 * dt));
    this.s += this.speed * dt;
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);
    if (this.tremorTimer > 0) this.tremorTimer = Math.max(0, this.tremorTimer - dt);

    const wantLift = this.finalStagger ? 1 : this.state === 'calm' && this.calmSink > 0.05 ? 0 : this.state === 'swim' || this.state === 'sink' ? 0 : 1;
    const rate = 1 / (wantLift > this.lift ? DRAGON.riseTime : this.state === 'calm' ? 6.0 : DRAGON.sinkTime);
    this.lift = Math.max(0, Math.min(1, this.lift + Math.sign(wantLift - this.lift) * rate * dt));

    const wantDroop = this.finalStagger ? 0.45 : this.state === 'stun' ? 1 : this.state === 'calm' ? 0.8 : 0;
    this.droop += (wantDroop - this.droop) * (1 - Math.exp(-3 * dt));
    this.stagger += ((this.finalStagger ? 1 : 0) - this.stagger) * (1 - Math.exp(-1.8 * dt));
    this.swayPhase += dt * (0.7 + 1.15 * this.stagger);
    const wantRecoil = this.state === 'aim' ? 6 : 0;
    this.recoil += (wantRecoil - this.recoil) * (1 - Math.exp(-(wantRecoil > 0 ? 4 : 9) * dt));
    const slamTele = Math.max(RAGE.minTelegraph, ATTACKS.slamTelegraph * Math.pow(1 - RAGE.telegraphDropPerBind, this.bound) * this.telegraphScale);
    if (this.state === 'slam') {
      if (this.clock < slamTele) {
        this.slamLift = smooth(this.clock / slamTele);
        this.slamDip = 0;
      } else {
        const dropT = Math.min(1, (this.clock - slamTele) / ATTACKS.slamDrop);
        this.slamLift = 1 - smooth(dropT);
        this.slamDip = smooth(dropT);
      }
    } else {
      this.slamLift *= Math.exp(-6 * dt);
      if (this.lift < 0.05) this.slamDip *= Math.exp(-4 * dt);
    }
    const wantCharge = this.state === 'aim'
      ? smooth(this.clock / DRAGON.aimTime)
      : this.state === 'fire'
        ? 1
        : this.state === 'slam'
          ? 0.45
          : this.state === 'pose'
            ? 0.22
            : 0.06;
    this.charge += (wantCharge - this.charge) * (1 - Math.exp(-8 * dt));
    const wantJaw = this.state === 'fire'
      ? 1
      : this.state === 'aim' || (this.state === 'slam' && this.clock < ATTACKS.slamTelegraph)
        ? 0.75
        : this.state === 'stun'
          ? 0.5
          : 0.22 + 0.1 * Math.sin(this.time * 0.9);
    this.jaw += (wantJaw - this.jaw) * (1 - Math.exp(-7 * dt));

    this.layBody(target, dt);
  }

  private think(target: Vector3): void {
    if (this.finalStagger) return;
    const c = this.clock;
    const rageScale = Math.pow(1 - RAGE.telegraphDropPerBind, this.bound) * this.telegraphScale;
    const baseAim = this.aimTimeOverride ?? DRAGON.aimTime;
    const aimDur = Math.max(RAGE.minTelegraph, baseAim * rageScale);
    const swimMin = Math.max(1.0, DRAGON.swimMin * Math.pow(1 - RAGE.swimDropPerBind, this.bound));
    switch (this.state) {
      case 'swim':
        if (this.allowRise && c > swimMin && this.pathY(this.s - DRAGON.neck * DRAGON.spacing * 0.73) < -11) {
          this.setState('rise');
        }
        break;
      case 'rise':
        if (c > DRAGON.riseTime) {
          if (this.noShootRise) this.setState('hold');
          else this.setState(this.riseMode === 'quake' ? 'hold' : 'aim');
        }
        break;
      case 'aim':
        if (c > aimDur) this.setState('fire');
        break;
      case 'fire': {
        const total = this.singleFireCycle ? 1 : 3 + this.bound;
        if (this.shots < total && c > this.shots * DRAGON.shotGap) {
          this.shots += 1;
          this.events.shoot(this.mouth, target);
        }
        if (c > total * DRAGON.shotGap + 0.3) this.setState('hold');
        break;
      }
      case 'hold':
        if (this.noShootRise) break;
        if (this.riseMode === 'quake') {
          if (c > ATTACKS.quakeHold) this.setState('slam');
        } else if (c > DRAGON.holdTime) {
          this.setState('sink');
        }
        break;
      case 'slam':
        if (!this.slammed && c >= Math.max(RAGE.minTelegraph, ATTACKS.slamTelegraph * rageScale) + ATTACKS.slamDrop) {
          this.slammed = true;
          this.events.slamImpact?.(this.points[0]!);
          this.setState('sink');
        }
        break;
      case 'stun':
        if (c > this.stunDuration) this.setState('sink');
        break;
      case 'sink':
        if (c > DRAGON.sinkTime) this.setState('swim');
        break;
      default:
        break;
    }
  }

  private pathY(s: number): number {
    const breathe = Math.sin(this.time * 0.55 + s * 0.02) * 1.1;
    const base = Math.cos((s / DRAGON.archLength) * TAU) * (DRAGON.archHeight + breathe) + DRAGON.archOffset;
    return base - this.calmSink * 24;
  }

  private path(s: number, out: Vector3): Vector3 {
    const a = s / DRAGON.ringRadius;
    const r = DRAGON.ringRadius + Math.sin(s * 0.045 + this.time * 0.35) * 7;
    return out.set(DRAGON.ringX + Math.cos(a) * r, this.pathY(s), DRAGON.ringZ + Math.sin(a) * r);
  }

  private layBody(target: Vector3, dt: number): void {
    let s = this.s;
    this.path(s, this.points[0]!);
    for (let i = 1; i < DRAGON.segments; i++) {
      // Langkah lintasan disesuaikan agar jarak antar-ruas tetap.
      let ds: number = DRAGON.spacing * 0.8;
      for (let k = 0; k < 2; k++) {
        const d = this.path(s - ds, this.tmp).distanceTo(this.points[i - 1]!);
        ds *= DRAGON.spacing / Math.max(d, 1e-3);
      }
      s -= ds;
      this.path(s, this.points[i]!);
    }

    this.anchor.copy(this.points[DRAGON.neck]!);
    this.tmp.subVectors(target, this.anchor).setY(0);
    if (this.tmp.lengthSq() > 1) {
      this.tmp.normalize();
      this.toTarget.lerp(this.tmp, 1 - Math.exp(-(this.state === 'stun' ? 0.3 : 2) * dt)).normalize();
    }
    const w = smooth(this.lift);
    if (w > 0) this.layNeck(w);
    if (this.flinchTimer > 0) {
      const k = this.flinchTimer / 0.45;
      for (let i = 0; i < 8; i++) {
        this.points[i]!.addScaledVector(this.flinchDir, k * (1 - i / 8) * 3.8);
      }
    }
    if (this.tremorTimer > 0 && this.tremorSeg >= 0) {
      const amp = Math.sin(this.time * 48) * 0.45 * Math.min(1, this.tremorTimer * 2);
      for (let i = Math.max(0, this.tremorSeg - 4); i <= Math.min(DRAGON.segments - 1, this.tremorSeg + 4); i++) {
        const fall = 1 - Math.abs(i - this.tremorSeg) / 5;
        this.points[i]!.y += amp * fall;
        this.points[i]!.x += amp * fall * 0.6;
      }
    }

    if (w > 0.4) this.tmp.subVectors(target, this.points[0]!).normalize();
    else this.tmp.subVectors(this.points[0]!, this.points[2]!).normalize();
    if (this.droop > 0.05) this.tmp.lerp(this.bez[0]!.copy(this.toTarget).setY(-0.8), this.droop * 0.8).normalize();
    this.look.lerp(this.tmp, 1 - Math.exp(-5 * dt)).normalize();
    this.mouth.copy(this.points[0]!).addScaledVector(this.look, 8).y -= 1.4;
  }

  private layNeck(w: number): void {
    const [p0, p1, p2, p3] = this.bez as [Vector3, Vector3, Vector3, Vector3];
    const t = this.time;
    const side = Math.sin(this.swayPhase) * (5 + 6.5 * this.stagger);
    const h = (27 + Math.sin(t * 1.1) * 1.6 - this.droop * (17 - 11 * this.stagger) + this.slamLift * 5.2) * (1 - this.slamDip);
    p0.copy(this.anchor);
    p3.copy(this.anchor).addScaledVector(this.toTarget, 15 - this.recoil + this.slamDip * 14);
    p3.y = h;
    p3.x += -this.toTarget.z * side * (1 - this.slamDip);
    p3.z += this.toTarget.x * side * (1 - this.slamDip);
    p1.copy(this.anchor).addScaledVector(this.toTarget, 9);
    p1.y = (this.anchor.y * 0.3 + 15) * (1 - this.slamDip * 0.65);
    p2.copy(p3).addScaledVector(this.toTarget, -27);
    p2.y += 7 - this.droop * 3 - this.slamDip * 4;

    // Kurva dicuplik ulang dengan jarak seragam supaya sisik tidak melar.
    const n = this.fine.length - 1;
    let total = 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const v = 1 - u;
      this.fine[i]!
        .set(0, 0, 0)
        .addScaledVector(p0, v * v * v)
        .addScaledVector(p1, 3 * v * v * u)
        .addScaledVector(p2, 3 * v * u * u)
        .addScaledVector(p3, u * u * u);
      if (i > 0) total += this.fine[i]!.distanceTo(this.fine[i - 1]!);
    }
    let seg = 1;
    let acc = 0;
    for (let i = 0; i <= DRAGON.neck; i++) {
      const goal = (i / DRAGON.neck) * total;
      let len = this.fine[seg]!.distanceTo(this.fine[seg - 1]!);
      while (seg < n && acc + len < goal) {
        acc += len;
        seg += 1;
        len = this.fine[seg]!.distanceTo(this.fine[seg - 1]!);
      }
      this.neck[i]!.lerpVectors(this.fine[seg - 1]!, this.fine[seg]!, Math.min(1, (goal - acc) / Math.max(len, 1e-4)));
    }
    for (let i = 0; i < DRAGON.neck; i++) {
      this.points[i]!.lerp(this.neck[DRAGON.neck - i]!, w);
    }
  }
}
