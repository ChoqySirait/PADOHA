import { Vector3 } from 'three';
import { ACTS, ActId, DIFFICULTIES, Difficulty, GATE_WIND_BONUS } from '../config/acts';
import { DRAGON, FLIGHT, KNOT_SEGMENTS, KNOT_TURNS, MAX_FEATHERS, ORBIT, RAGE, SKILLS } from '../config/tuning';
import { ControlState } from '../core/input';
import { createRng } from '../core/rng';
import { AttackKind, AttackManager } from './attacks';
import { Campaign } from './campaign';
import { DragonMotion, DragonState } from './dragon-motion';
import { Fireball, FireballHit, FireballPool } from './fireballs';
import { Flight, OrbitAssist, OrbitTarget } from './flight';
import { GeyserManager } from './geysers';
import { SkillsManager } from './skills';
import { waveHeight } from './waves';
import { WindingTracker } from './winding';
import { WorldPhysics, bodyRadiusAt } from './world-physics';

export type SessionPhase = 'idle' | 'playing' | 'won' | 'lost';

export interface SessionEvents {
  dragon(state: DragonState): void;
  shot(at: Vector3): void;
  fireball(kind: FireballHit, f: Fireball): void;
  hurt(featherLeft: number): void;
  bound(index: number, at: Vector3): void;
  dash(): void;
  bump(at: Vector3): void;
  rockBump?(at: Vector3): void;
  phase(next: SessionPhase): void;
  attackHint?(kind: Exclude<AttackKind, 'fire'>): void;
  quakeImpact?(x: number, z: number): void;
  tailSweep?(at: Vector3): void;
  vortexStart?(at: Vector3): void;
  geyserTelegraph?(at: Vector3): void;
  geyserErupt?(at: Vector3): void;
  actChange?(act: ActId): void;
  gate?(index: number, at: Vector3): void;
  act1Silence?(on: boolean): void;
  act1Emerge?(): void;
  hornPrompt?(): void;
  hornStrike?(at: Vector3): void;
  lantern?(index: number, litCount: number, at: Vector3): void;
  actFailed?(act: ActId): void;
  gust?(origin: Vector3): void;
  blaze?(): void;
  nearMiss?(kind: 'fire' | 'tail' | 'gap' | 'arch'): void;
  knotResist?(at: Vector3): void;
  knotSlip?(): void;
}

export interface Knot extends OrbitTarget {
  segment: number;
  readonly tracker: WindingTracker;
  readonly last: Vector3;
  enabled: boolean;
  bound: boolean;
  resisted: boolean;
  everDecayed: boolean;
  slipped: boolean;
  baseTurns: number;
  progress: number;
}

export function bodyRadius(u: number): number {
  return bodyRadiusAt(u);
}

/** Satu permainan utuh: mode latihan (kompatibel tes) atau kampanye empat babak. */
export class Session {
  readonly flight = new Flight();
  readonly dragon: DragonMotion;
  readonly fireballs = new FireballPool();
  readonly attacks: AttackManager;
  readonly geysers: GeyserManager;
  readonly campaign = new Campaign();
  readonly skills = new SkillsManager();
  readonly knots: Knot[];
  phase: SessionPhase = 'idle';
  feathers: number = MAX_FEATHERS;
  maxFeathers: number = MAX_FEATHERS;
  invulnerable = 0;
  time = 0;
  playTime = 0;
  storm = 1;
  stormGoal = 1;
  active: Knot | null = null;

  private readonly physics = new WorldPhysics();
  private rng = createRng(77);
  private firePatternIndex = 0;
  private firePattern: 'burst' | 'fan' | 'rain' = 'burst';
  private boringClock = 0;
  private turnDiscount = 0;
  private readonly velocity = new Vector3();
  private readonly idleTarget = new Vector3(-95, 10, -6);
  private readonly tmp = new Vector3();
  private readonly boundFlags: boolean[] = [false, false, false, false];
  private readonly assist: OrbitAssist = { reachBonus: 0, pull: 0.22, turnRate: ORBIT.turnRate };

  constructor(private readonly events: SessionEvents) {
    this.attacks = new AttackManager({
      hint: (kind) => events.attackHint?.(kind),
      quakeImpact: (x, z) => events.quakeImpact?.(x, z),
      tailSweep: (at) => events.tailSweep?.(at),
      vortexStart: (at) => events.vortexStart?.(at),
      playerHit: (source) => this.damagePlayer(source),
      tailNearMiss: () => {
        this.skills.addBlaze(SKILLS.blazeNearMiss);
        this.campaign.stats.nearMisses += 1;
        this.events.nearMiss?.('tail');
      },
    });
    this.geysers = new GeyserManager({
      telegraph: (at) => this.events.geyserTelegraph?.(at),
      erupt: (at) => this.events.geyserErupt?.(at),
      playerHit: (source) => this.damagePlayer(source),
    });
    this.dragon = new DragonMotion({
      enter: (s) => {
        if (s === 'aim') {
          const allowRain = this.campaign.act === 3;
          const idx = this.firePatternIndex % (allowRain ? 3 : 2);
          this.firePattern = idx === 0 ? 'burst' : idx === 1 ? 'fan' : 'rain';
          this.firePatternIndex += 1;
          this.dragon.singleFireCycle = this.firePattern !== 'burst';
        }
        events.dragon(s);
      },
      shoot: (origin) => {
        if (this.firePattern === 'fan') {
          if (this.fireballs.spawnFan(origin, this.flight.position, this.velocity) > 0) events.shot(origin);
        } else if (this.firePattern === 'rain') {
          if (this.fireballs.spawnRain(origin, this.flight.position, this.rng) > 0) events.shot(origin);
        } else {
          const f = this.fireballs.spawn(origin, this.flight.position, this.velocity);
          if (f) events.shot(f.position);
        }
      },
      slamImpact: (origin) => this.attacks.onSlamImpact(origin),
    });
    this.knots = KNOT_SEGMENTS.map((segment) => {
      const radius = bodyRadius(segment / (DRAGON.segments - 1));
      return {
        segment, radius, halfLength: ORBIT.halfLength, enabled: false, bound: false, resisted: false, everDecayed: false, slipped: false, baseTurns: KNOT_TURNS[0], active: false, progress: 0,
        center: new Vector3(), axis: new Vector3(1, 0, 0), velocity: new Vector3(), last: new Vector3(),
        tracker: new WindingTracker(radius + ORBIT.minGap, radius + ORBIT.reach, ORBIT.halfLength, 0.9),
      };
    });
    this.configurePracticeKnots();
    this.dragon.step(1 / 60, this.idleTarget);
    this.dragon.snapshot();
    this.updateKnots(0);
  }

  get enabledKnotCount(): number {
    let n = 0;
    for (const k of this.knots) if (k.enabled) n += 1;
    return n;
  }

  get boundCount(): number {
    let n = 0;
    for (const k of this.knots) if (k.enabled && k.bound) n += 1;
    return n;
  }

  /**
   * Tanpa argumen kelima: mode latihan (3 ikatan lama, kompatibel tes).
   * Dengan act 1..4: mode kampanye empat babak.
   */
  start(x: number, y: number, z: number, yaw: number, act?: ActId, difficulty: Difficulty = 'normal'): void {
    this.rng = createRng(77);
    this.firePatternIndex = 0;
    this.firePattern = 'burst';
    this.boringClock = 0;
    this.turnDiscount = 0;
    this.physics.reset();
    this.flight.reset(x, y, z, yaw);
    this.playTime = 0;
    this.campaign.configure(act ?? null, difficulty, true);
    const diff = DIFFICULTIES[difficulty];
    this.maxFeathers = diff.feathers;
    this.assist.reachBonus = diff.orbitReachBonus;
    this.assist.pull = diff.orbitPull;
    this.assist.turnRate = diff.orbitTurnRate;
    if (act === undefined) {
      this.enterPractice();
    } else {
      this.enterAct(act);
    }
    this.setPhase('playing');
  }

  /** Mengulang babak setelah bulu habis: ikatan yang sudah terkunci tidak hilang. */
  retryAct(act: ActId): void {
    const kept = this.knots.map((k) => k.enabled && k.bound);
    this.enterAct(act);
    let n = 0;
    kept.forEach((held, i) => {
      const k = this.knots[i]!;
      if (!held || !k.enabled) return;
      k.bound = true;
      k.progress = 1;
      n += 1;
    });
    this.dragon.bound = n;
    this.updateKnots(0);
  }

  /** Berpindah ke babak berikutnya tanpa memutus kendali pemain. */
  enterAct(act: ActId): void {
    const cfg = ACTS[act];
    const diff = DIFFICULTIES[this.campaign.difficulty];
    this.campaign.configure(act, this.campaign.difficulty, false);
    this.fireballs.clear();
    this.attacks.clear(this.dragon);
    this.geysers.clear();
    this.attacks.allowVortex = cfg.allowVortex;
    this.attacks.telegraphScale = diff.telegraphScale;
    this.geysers.telegraphScale = diff.telegraphScale;
    this.feathers = this.maxFeathers;
    this.invulnerable = 2.0;
    this.stormGoal = cfg.storm;
    this.dragon.bound = 0;
    this.dragon.grip = 0;
    this.dragon.chaseScale = 1;
    this.dragon.telegraphScale = diff.telegraphScale;
    this.dragon.swimSpeedScale = cfg.swimSpeedScale;
    this.dragon.aimTimeOverride = cfg.aimTime;
    this.dragon.noShootRise = false;
    this.dragon.finalStagger = false;
    this.dragon.calmSink = 0;
    this.dragon.allowRise = cfg.allowRise;
    this.boringClock = 0;
    this.turnDiscount = 0;
    this.skills.reset(act >= 2, act >= 2);
    this.applyKnotSpecs(cfg.knots);
    if (act === 1) {
      this.dragon.setState('swim');
      this.campaign.syncGates(this.time, this.storm, this.dragon);
    } else if (act === 2 || act === 3) {
      this.dragon.setState('swim');
    } else {
      this.dragon.setState('calm');
    }
    this.updateKnots(0);
    this.events.actChange?.(act);
  }

  stop(): void {
    this.fireballs.clear();
    this.attacks.clear(this.dragon);
    this.geysers.clear();
    this.stormGoal = 1;
    this.dragon.bound = 0;
    this.dragon.swimSpeedScale = 1;
    this.dragon.aimTimeOverride = null;
    this.dragon.noShootRise = false;
    this.dragon.finalStagger = false;
    this.dragon.calmSink = 0;
    this.campaign.configure(null, 'normal', true);
    this.skills.reset(false, false);
    this.configurePracticeKnots();
    this.dragon.setState('pose');
    this.dragon.snapshot();
    this.setPhase('idle');
  }

  step(dt: number, input: ControlState): void {
    this.time += dt;
    this.storm += (this.stormGoal - this.storm) * (1 - Math.exp(-0.5 * dt));
    const flying = this.phase === 'playing' || this.phase === 'won';
    this.dragon.snapshot();
    this.dragon.step(dt, flying ? this.flight.position : this.idleTarget);
    this.attacks.bendTail(dt, this.dragon);
    this.updateKnots(dt);
    if (!flying) return;

    if (this.phase === 'playing') {
      this.playTime += dt;
      this.campaign.stats.actTime += dt;
      this.campaign.stats.totalTime += dt;
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.active = this.nearestKnot();
    const wasDashing = this.flight.dashing;
    if (input.gust && this.skills.tryGust(this.flight)) {
      this.events.gust?.(this.skills.gustOrigin);
    }
    if (input.blaze && this.skills.tryBlaze()) {
      this.events.blaze?.();
    }
    this.skills.step(dt, this.flight);
    if (this.skills.gustActive) {
      for (const f of this.fireballs.items) {
        if (f.active && !f.returned && f.position.distanceTo(this.skills.gustOrigin) <= this.skills.gustRadius) {
          f.active = false;
          this.events.fireball('water', f);
        }
      }
      // Hembusan mendorong burung sedikit ke atas supaya terasa bertenaga.
      if (this.skills.gustTimer < 0.2) this.flight.position.y += SKILLS.gustLift * dt;
    }
    const speedScale = this.skills.blazeActive ? SKILLS.blazeSpeedScale : 1;
    this.flight.step(dt, input, this.time, this.storm, this.active, this.assist, speedScale);
    if (this.flight.dashing && !wasDashing) this.events.dash();
    this.velocity.subVectors(this.flight.position, this.flight.previous).divideScalar(dt);
    this.physics.collide(
      this.flight.position, this.velocity, this.dragon, this.campaign.islandRise, this.time,
      (at) => this.events.bump(at),
      (at) => (this.events.rockBump ? this.events.rockBump(at) : this.events.bump(at)),
    );
    const gap = this.physics.checkNearMiss(dt, this.flight.position, this.dragon, this.flight.orbiting ? 0 : this.flight.speed);
    if (gap) {
      this.flight.wind = Math.min(FLIGHT.windMax, this.flight.wind + 15);
      this.skills.addBlaze(SKILLS.blazeNearMiss);
      this.campaign.stats.nearMisses += 1;
      this.events.nearMiss?.(gap);
    }
    if (this.phase !== 'playing') return;

    const stage = this.campaign.stage;
    if (stage === 'gates') {
      this.campaign.stepGates(
        dt, this.time, this.storm, this.flight, this.dragon,
        (idx, at) => {
          this.flight.wind = Math.min(FLIGHT.windMax, this.flight.wind + GATE_WIND_BONUS);
          this.events.gate?.(idx, at);
        },
        () => this.events.act1Silence?.(true),
      );
      return;
    }
    if (stage === 'roar') {
      this.campaign.stepRoar(
        dt, this.dragon,
        () => {
          this.events.act1Silence?.(false);
          this.events.act1Emerge?.();
        },
        () => this.enterAct(2),
      );
      return;
    }
    if (stage === 'hornFinale') {
      this.campaign.stepHornFinale(this.flight, this.dragon, (at) => {
        this.events.hornStrike?.(at);
        this.enterAct(4);
      });
      return;
    }
    if (stage === 'island') {
      this.dragon.calmSink = Math.min(1, this.campaign.islandRise * 0.85);
      this.campaign.stepIsland(
        dt,
        this.time,
        this.storm,
        this.flight,
        (idx, litCount, at) => this.events.lantern?.(idx, litCount, at),
        () => this.setPhase('won'),
      );
      return;
    }

    const dodging = this.flight.dashing || this.invulnerable > 0 || this.skills.blazeActive;
    this.attacks.step(
      dt, this.time, this.storm, this.boundCount, this.dragon, this.flight,
      dodging,
    );
    if (this.phase !== 'playing') return;
    const geyserEnabled = this.campaign.act === 3 && this.campaign.stage === 'combat' && this.boundCount >= 1;
    this.geysers.step(dt, geyserEnabled, this.attacks.vortex.phase !== 'idle', this.flight, dodging, this.rng);
    if (this.phase !== 'playing') return;

    const windMult = this.skills.blazeActive ? SKILLS.blazeWindMult : 1;
    for (const k of this.knots) {
      if (!k.enabled || k.bound) continue;
      const prev = k.progress;
      if (k.active) k.progress = k.tracker.update(this.flight.position, k.center, k.axis, dt, windMult);
      else if (k.progress > 0) k.progress = k.tracker.decay(dt);
      if (k.progress < prev - 0.002 && prev > 0.12) {
        k.everDecayed = true;
        if (!k.slipped && prev >= 0.25 && k.progress < 0.1) {
          k.slipped = true;
          this.events.knotSlip?.();
        }
      }
      if (k.progress >= 0.25) k.slipped = false;
      if (!k.resisted && k.progress >= RAGE.resistProgress) {
        k.resisted = true;
        this.dragon.triggerTremor(k.segment, 0.75);
        this.events.knotResist?.(k.center);
        if (this.dragon.lift > 0.5) {
          this.fireballs.spawn(this.dragon.mouth, this.flight.position, this.velocity);
          this.tmp.copy(this.flight.position).addScaledVector(this.velocity, 0.35);
          this.fireballs.spawn(this.dragon.mouth, this.tmp, this.velocity);
        }
      }
      if (k.progress >= 1) this.bind(k);
    }
    this.stepPacing(dt);
    this.dragon.grip = this.flight.orbiting && this.active && this.active.progress > 0.08 ? 1 : 0;
    this.fireballs.step(
      dt, this.time, this.storm, this.flight.position, this.flight.guarding,
      dodging, this.dragon.points[0]!, this.onFireball,
      this.flight.guardLeft, () => {
        this.skills.addBlaze(SKILLS.blazeNearMiss);
        this.campaign.stats.nearMisses += 1;
        this.events.nearMiss?.('fire');
      },
    );
  }

  private enterPractice(): void {
    this.fireballs.clear();
    this.attacks.clear(this.dragon);
    this.geysers.clear();
    this.attacks.allowVortex = true;
    this.attacks.telegraphScale = 1;
    this.feathers = MAX_FEATHERS;
    this.maxFeathers = MAX_FEATHERS;
    this.invulnerable = 2;
    this.stormGoal = 1.35;
    this.dragon.bound = 0;
    this.dragon.swimSpeedScale = 1;
    this.dragon.aimTimeOverride = null;
    this.dragon.noShootRise = false;
    this.dragon.finalStagger = false;
    this.dragon.calmSink = 0;
    this.dragon.allowRise = true;
    this.skills.reset(false, false);
    this.configurePracticeKnots();
    this.dragon.setState('sink');
    this.updateKnots(0);
  }

  private configurePracticeKnots(): void {
    const segs = [17, 61, 108];
    for (let i = 0; i < this.knots.length; i++) {
      const k = this.knots[i]!;
      k.enabled = i < segs.length;
      if (k.enabled) {
        k.segment = segs[i]!;
        k.radius = bodyRadius(k.segment / (DRAGON.segments - 1));
        k.halfLength = ORBIT.halfLength;
        k.tracker.halfLength = ORBIT.halfLength;
        k.baseTurns = KNOT_TURNS[0];
        k.tracker.turns = KNOT_TURNS[0];
      }
      k.bound = false;
      k.resisted = false;
      k.everDecayed = false;
      k.slipped = false;
      k.progress = 0;
      k.tracker.reset();
    }
  }

  private applyKnotSpecs(specs: readonly { segment: number; turns: number; halfLength: number }[]): void {
    for (let i = 0; i < this.knots.length; i++) {
      const k = this.knots[i]!;
      const spec = specs[i];
      k.bound = false;
      k.resisted = false;
      k.everDecayed = false;
      k.slipped = false;
      k.progress = 0;
      k.tracker.reset();
      if (spec) {
        k.enabled = true;
        k.segment = spec.segment;
        k.radius = bodyRadius(k.segment / (DRAGON.segments - 1));
        k.halfLength = spec.halfLength;
        k.tracker.halfLength = spec.halfLength;
        k.baseTurns = spec.turns;
        k.tracker.turns = Math.max(1, spec.turns - this.turnDiscount);
      } else {
        k.enabled = false;
      }
    }
  }

  private applyTurnDiscount(): void {
    for (const k of this.knots) {
      if (k.enabled && !k.bound) {
        k.tracker.turns = Math.max(1, k.baseTurns - this.turnDiscount);
      }
    }
  }

  private stepPacing(dt: number): void {
    const anyAttack = this.attacks.quake.active || this.attacks.tail.phase !== 'idle'
      || this.attacks.vortex.phase !== 'idle' || this.dragon.state === 'aim'
      || this.dragon.state === 'fire' || this.dragon.state === 'slam' || this.dragon.state === 'rise';
    const anyKnot = this.active !== null;
    if (anyAttack || anyKnot || this.campaign.stage === 'gates') {
      this.boringClock = 0;
    } else {
      this.boringClock += dt;
    }
    const dist = this.dragon.points[0]!.distanceTo(this.flight.position);
    const far = this.dragon.state === 'swim' && dist > RAGE.chaseDist;
    const goalScale = this.boringClock >= RAGE.boringLimit || far ? RAGE.maxChaseSpeedScale : 1;
    this.dragon.chaseScale += (goalScale - this.dragon.chaseScale) * (1 - Math.exp(-2 * dt));
    if (this.boringClock >= RAGE.boringLimit && this.dragon.state === 'swim') {
      this.tmp.subVectors(this.dragon.points[0]!, this.flight.position);
      const ahead = this.tmp.dot(this.flight.forward);
      if (ahead > 45 && dist >= 60 && dist <= 110) {
        this.boringClock = 0;
        this.dragon.forceRise();
      }
    }
  }

  private bind(k: Knot): void {
    k.bound = true;
    k.progress = 1;
    this.turnDiscount = 0;
    const n = this.boundCount;
    if (this.campaign.act === null) {
      const base = KNOT_TURNS[Math.min(n, KNOT_TURNS.length - 1)]!;
      for (const other of this.knots) {
        if (other.enabled && !other.bound) {
          other.baseTurns = base;
          other.tracker.turns = base;
        }
      }
      this.stormGoal = 1.35 + n * 0.2;
    } else {
      this.applyTurnDiscount();
    }
    this.dragon.bound = n;
    if (this.campaign.act !== null || n === 2) this.feathers = Math.min(this.maxFeathers, this.feathers + 1);
    if (!k.everDecayed) this.campaign.stats.unbrokenBindings += 1;
    this.flight.levelOut(0.5);
    this.skills.addBlaze(SKILLS.blazeBind);
    this.events.bound(n, k.center);
    if (n >= this.enabledKnotCount) {
      this.fireballs.clear();
      this.attacks.clear(this.dragon);
      this.geysers.clear();
      if (this.campaign.act === 2) {
        this.enterAct(3);
      } else if (this.campaign.act === 3) {
        this.campaign.startHornFinale(this.dragon);
        this.events.hornPrompt?.();
      } else {
        this.stormGoal = 0.7;
        this.dragon.setState('calm');
        this.setPhase('won');
      }
    }
  }

  private damagePlayer(source?: Vector3): void {
    this.feathers -= 1;
    this.invulnerable = FLIGHT.invulnerable;
    this.campaign.stats.hits += 1;
    if (source) this.flight.knockback(source, 12, 0.25);
    this.events.hurt(this.feathers);
    if (this.feathers <= 0) {
      this.fireballs.clear();
      this.attacks.clear(this.dragon);
      this.geysers.clear();
      if (this.campaign.act !== null) {
        this.events.actFailed?.(this.campaign.act);
      } else {
        this.setPhase('lost');
      }
    }
  }

  private readonly onFireball = (kind: FireballHit, f: Fireball): void => {
    this.events.fireball(kind, f);
    if (kind === 'guard') {
      if (f.perfect) {
        this.campaign.stats.perfectParries += 1;
        this.skills.addBlaze(SKILLS.blazePerfectGuard);
      } else {
        this.skills.addBlaze(SKILLS.blazeNormalGuard);
      }
      return;
    }
    if (kind === 'dragon') {
      this.dragon.flinch(f.velocity);
      this.dragon.stun(f.perfect ? SKILLS.perfectStunScale : 1);
      this.turnDiscount = 1;
      this.applyTurnDiscount();
      return;
    }
    if (kind !== 'player') return;
    this.damagePlayer(f.position);
  };

  private setPhase(next: SessionPhase): void {
    this.phase = next;
    this.events.phase(next);
  }

  private updateKnots(dt: number): void {
    const pts = this.dragon.points;
    for (let i = 0; i < this.knots.length; i++) {
      const k = this.knots[i]!;
      k.last.copy(k.center);
      k.center.copy(pts[k.segment]!);
      k.axis.subVectors(pts[k.segment + 1]!, pts[k.segment - 1]!).normalize();
      if (dt > 0) k.velocity.subVectors(k.center, k.last).divideScalar(dt);
      const water = waveHeight(k.center.x, k.center.z, this.time, this.storm);
      k.active = k.enabled && !k.bound && k.center.y > water + 2;
      this.boundFlags[i] = k.enabled && k.bound;
    }
    this.dragon.boundMask = this.boundFlags;
  }

  private nearestKnot(): Knot | null {
    let best: Knot | null = null;
    let bestD = Infinity;
    for (const k of this.knots) {
      if (!k.enabled || !k.active) continue;
      const d = k.center.distanceToSquared(this.flight.position);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }
}
