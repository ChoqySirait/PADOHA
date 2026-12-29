import { Vector3 } from 'three';
import { DRAGON, FLIGHT, KNOT_SEGMENTS, KNOT_TURNS, MAX_FEATHERS, ORBIT } from '../config/tuning';
import { ROCKS } from '../config/world';
import { ControlState } from '../core/input';
import { AttackKind, AttackManager } from './attacks';
import { DragonMotion, DragonState } from './dragon-motion';
import { Fireball, FireballHit, FireballPool } from './fireballs';
import { Flight, OrbitTarget } from './flight';
import { waveHeight } from './waves';
import { WindingTracker } from './winding';

export type SessionPhase = 'idle' | 'playing' | 'won' | 'lost';

export interface SessionEvents {
  dragon(state: DragonState): void;
  shot(at: Vector3): void;
  fireball(kind: FireballHit, f: Fireball): void;
  hurt(featherLeft: number): void;
  bound(index: number, at: Vector3): void;
  dash(): void;
  bump(at: Vector3): void;
  phase(next: SessionPhase): void;
  attackHint?(kind: Exclude<AttackKind, 'fire'>): void;
  quakeImpact?(x: number, z: number): void;
  tailSweep?(at: Vector3): void;
  vortexStart?(at: Vector3): void;
}

export interface Knot extends OrbitTarget {
  readonly segment: number;
  readonly tracker: WindingTracker;
  readonly last: Vector3;
  bound: boolean;
  progress: number;
}

export function bodyRadius(u: number): number {
  return 4.3 * Math.pow(Math.min(1, u * 9 + 0.5), 0.8) * Math.pow(1 - u, 0.55) + 0.05;
}

/** Satu permainan utuh: terbang, naga, serangan, ikatan, menang, dan kalah. */
export class Session {
  readonly flight = new Flight();
  readonly dragon: DragonMotion;
  readonly fireballs = new FireballPool();
  readonly attacks: AttackManager;
  readonly knots: Knot[];
  phase: SessionPhase = 'idle';
  feathers: number = MAX_FEATHERS;
  invulnerable = 0;
  time = 0;
  playTime = 0;
  storm = 1;
  stormGoal = 1;
  active: Knot | null = null;

  private bumpAt = 0;
  private readonly velocity = new Vector3();
  private readonly idleTarget = new Vector3(-95, 10, -6);
  private readonly tmp = new Vector3();
  private readonly boundFlags: boolean[] = [];

  constructor(private readonly events: SessionEvents) {
    this.attacks = new AttackManager({
      hint: (kind) => events.attackHint?.(kind),
      quakeImpact: (x, z) => events.quakeImpact?.(x, z),
      tailSweep: (at) => events.tailSweep?.(at),
      vortexStart: (at) => events.vortexStart?.(at),
      playerHit: () => this.damagePlayer(),
    });
    this.dragon = new DragonMotion({
      enter: (s) => events.dragon(s),
      shoot: (origin) => {
        const f = this.fireballs.spawn(origin, this.flight.position, this.velocity);
        if (f) events.shot(f.position);
      },
      slamImpact: (origin) => this.attacks.onSlamImpact(origin),
    });
    this.knots = KNOT_SEGMENTS.map((segment) => {
      const radius = bodyRadius(segment / (DRAGON.segments - 1));
      return {
        segment, radius, bound: false, active: false, progress: 0,
        center: new Vector3(), axis: new Vector3(1, 0, 0), velocity: new Vector3(), last: new Vector3(),
        tracker: new WindingTracker(radius + ORBIT.minGap, radius + ORBIT.reach, ORBIT.halfLength, 0.9),
      };
    });
    this.dragon.step(1 / 60, this.idleTarget);
    this.updateKnots(0);
  }

  get boundCount(): number {
    let n = 0;
    for (const k of this.knots) if (k.bound) n += 1;
    return n;
  }

  start(x: number, y: number, z: number, yaw: number): void {
    this.flight.reset(x, y, z, yaw);
    this.fireballs.clear();
    for (const k of this.knots) {
      k.bound = false;
      k.progress = 0;
      k.tracker.reset();
      k.tracker.turns = KNOT_TURNS[0];
    }
    this.feathers = MAX_FEATHERS;
    this.invulnerable = 2;
    this.playTime = 0;
    this.stormGoal = 1.35;
    this.dragon.bound = 0;
    this.attacks.clear(this.dragon);
    this.dragon.setState('sink');
    this.setPhase('playing');
  }

  stop(): void {
    this.fireballs.clear();
    this.attacks.clear(this.dragon);
    this.stormGoal = 1;
    this.dragon.bound = 0;
    for (const k of this.knots) k.bound = false;
    this.dragon.setState('pose');
    this.setPhase('idle');
  }

  step(dt: number, input: ControlState): void {
    this.time += dt;
    this.storm += (this.stormGoal - this.storm) * (1 - Math.exp(-0.5 * dt));
    const flying = this.phase === 'playing' || this.phase === 'won';
    this.dragon.step(dt, flying ? this.flight.position : this.idleTarget);
    this.attacks.bendTail(dt, this.dragon);
    this.updateKnots(dt);
    if (!flying) return;

    if (this.phase === 'playing') this.playTime += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.active = this.nearestKnot();
    const wasDashing = this.flight.dashing;
    this.flight.step(dt, input, this.time, this.storm, this.active);
    if (this.flight.dashing && !wasDashing) this.events.dash();
    this.velocity.subVectors(this.flight.position, this.flight.previous).divideScalar(dt);
    this.collideBody();
    if (this.phase !== 'playing') return;

    this.attacks.step(
      dt,
      this.time,
      this.storm,
      this.boundCount,
      this.dragon,
      this.flight,
      this.flight.dashing || this.invulnerable > 0,
    );
    if (this.phase !== 'playing') return;

    for (const k of this.knots) {
      if (k.bound) continue;
      if (k.active) k.progress = k.tracker.update(this.flight.position, k.center, k.axis, dt);
      else if (k.progress > 0) k.progress = k.tracker.decay(dt);
      if (k.progress >= 1) this.bind(k);
    }
    this.dragon.grip = this.flight.orbiting && this.active && this.active.progress > 0.08 ? 1 : 0;
    this.fireballs.step(
      dt, this.time, this.storm, this.flight.position, this.flight.guarding,
      this.flight.dashing || this.invulnerable > 0, this.dragon.points[0]!, this.onFireball,
    );
  }

  private bind(k: Knot): void {
    k.bound = true;
    k.progress = 1;
    const n = this.boundCount;
    for (const other of this.knots) if (!other.bound) other.tracker.turns = KNOT_TURNS[Math.min(n, KNOT_TURNS.length - 1)]!;
    this.dragon.bound = n;
    this.stormGoal = 1.35 + n * 0.2;
    if (n === 2) this.feathers = Math.min(MAX_FEATHERS, this.feathers + 1);
    this.events.bound(n, k.center);
    if (n === this.knots.length) {
      this.fireballs.clear();
      this.attacks.clear(this.dragon);
      this.stormGoal = 0.7;
      this.dragon.setState('calm');
      this.setPhase('won');
    }
  }

  private damagePlayer(): void {
    this.feathers -= 1;
    this.invulnerable = FLIGHT.invulnerable;
    this.events.hurt(this.feathers);
    if (this.feathers <= 0) {
      this.fireballs.clear();
      this.attacks.clear(this.dragon);
      this.setPhase('lost');
    }
  }

  private readonly onFireball = (kind: FireballHit, f: Fireball): void => {
    this.events.fireball(kind, f);
    if (kind === 'dragon') this.dragon.stun();
    if (kind !== 'player') return;
    this.damagePlayer();
  };

  private setPhase(next: SessionPhase): void {
    this.phase = next;
    this.events.phase(next);
  }

  private updateKnots(dt: number): void {
    const pts = this.dragon.points;
    for (const k of this.knots) {
      k.last.copy(k.center);
      k.center.copy(pts[k.segment]!);
      k.axis.subVectors(pts[k.segment + 1]!, pts[k.segment - 1]!).normalize();
      if (dt > 0) k.velocity.subVectors(k.center, k.last).divideScalar(dt);
      const water = waveHeight(k.center.x, k.center.z, this.time, this.storm);
      k.active = !k.bound && k.center.y > water + 2;
    }
    this.dragon.boundMask = this.boundFlags;
    for (let i = 0; i < this.knots.length; i++) this.boundFlags[i] = this.knots[i]!.bound;
  }

  private nearestKnot(): Knot | null {
    let best: Knot | null = null;
    let bestD = Infinity;
    for (const k of this.knots) {
      if (!k.active) continue;
      const d = k.center.distanceToSquared(this.flight.position);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }

  /** Batu karang mendorong burung ke samping; puncaknya bisa dilewati. */
  private collideRocks(p: Vector3): void {
    for (const [x, z, r, h] of ROCKS) {
      if (p.y > h + 1) continue;
      const reach = r * (1.15 - 0.6 * Math.max(0, p.y / h)) + 1.1;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d >= reach || d < 1e-3) continue;
      p.x += (dx / d) * (reach - d);
      p.z += (dz / d) * (reach - d);
      if (this.time > this.bumpAt && (this.velocity.x * dx + this.velocity.z * dz) / d < -12) {
        this.bumpAt = this.time + 0.6;
        this.events.bump(p);
      }
    }
  }

  /** Menyentuh badan naga mendorong burung keluar tanpa mengurangi bulu. */
  private collideBody(): void {
    const pts = this.dragon.points;
    const p = this.flight.position;
    this.collideRocks(p);
    // Moncong diperlakukan sebagai bola terpisah di depan kepala.
    this.tmp.copy(pts[0]!).addScaledVector(this.dragon.look, 6).sub(p).negate();
    const snout = this.tmp.length();
    if (snout < 5) p.addScaledVector(this.tmp.divideScalar(Math.max(snout, 1e-3)), 5 - snout);
    for (let i = 0; i < pts.length; i++) {
      const min = (i < 4 ? 5 : bodyRadius(i / (pts.length - 1))) + 0.9;
      this.tmp.subVectors(p, pts[i]!);
      const d = this.tmp.length();
      if (d >= min) continue;
      p.addScaledVector(this.tmp.divideScalar(Math.max(d, 1e-3)), min - d);
      if (this.velocity.dot(this.tmp) < -12 && this.time > this.bumpAt) {
        this.bumpAt = this.time + 0.6;
        this.events.bump(p);
      }
      return;
    }
  }
}
