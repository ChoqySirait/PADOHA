import { Vector3 } from 'three';
import {
  ACT1_EMERGE_SECONDS,
  ACT1_GATES,
  ACT1_SILENCE_SECONDS,
  ACT4_AFTER_ALL_LIT,
  ACT4_DURATION,
  ACT4_MAX_DURATION,
  ACT4_RISE_DURATION,
  ACTS,
  ActId,
  Difficulty,
  GATE_RADIUS,
  HORN_TARGET_OFFSET_Y,
  HORN_TARGET_RADIUS,
  LANTERN_RADIUS,
} from '../config/acts';
import { DRAGON } from '../config/tuning';
import { BOATS } from '../config/world';
import { boatPosition } from './boats';
import { DragonMotion } from './dragon-motion';
import { Flight } from './flight';
import { waveHeight } from './waves';

export type CampaignStage = 'practice' | 'gates' | 'roar' | 'combat' | 'hornFinale' | 'island' | 'done';

export interface RunStats {
  hits: number;
  perfectParries: number;
  nearMisses: number;
  unbrokenBindings: number;
  actTime: number;
  totalTime: number;
}

/** Mesin status empat babak plus catatan statistik permainan. Logika murni tanpa DOM. */
export class Campaign {
  act: ActId | null = null;
  difficulty: Difficulty = 'normal';
  stage: CampaignStage = 'practice';
  gateIndex = 0;
  readonly gatePos = new Vector3();
  readonly gateAxis = new Vector3(0, 0, 1);
  readonly nextGatePos = new Vector3();
  readonly nextGateAxis = new Vector3(0, 0, 1);
  hasNextGate = false;
  readonly hornTarget = new Vector3();
  roarPhase: 'none' | 'silence' | 'emerge' = 'none';
  roarClock = 0;
  islandClock = 0;
  islandRise = 0;
  musicSilence = false;
  readonly lanterns: number[] = BOATS.map(() => 0);
  lanternLitCount = 0;
  allLanternsLitAt: number | null = null;
  readonly nearestLanternPos = new Vector3();
  hasUnlitLantern = false;
  readonly stats: RunStats = {
    hits: 0,
    perfectParries: 0,
    nearMisses: 0,
    unbrokenBindings: 0,
    actTime: 0,
    totalTime: 0,
  };

  private readonly tmp = new Vector3();
  private readonly boatTmp = new Vector3();

  configure(act: ActId | null, difficulty: Difficulty, resetTotal = false): void {
    this.act = act;
    this.difficulty = difficulty;
    this.gateIndex = 0;
    this.hasNextGate = false;
    this.roarPhase = 'none';
    this.roarClock = 0;
    this.islandClock = 0;
    this.islandRise = 0;
    this.musicSilence = false;
    for (let i = 0; i < this.lanterns.length; i++) this.lanterns[i] = 0;
    this.lanternLitCount = 0;
    this.allLanternsLitAt = null;
    this.hasUnlitLantern = act === 4;
    this.stats.actTime = 0;
    if (resetTotal) {
      this.stats.hits = 0;
      this.stats.perfectParries = 0;
      this.stats.nearMisses = 0;
      this.stats.unbrokenBindings = 0;
      this.stats.totalTime = 0;
    }
    if (act === null) this.stage = 'practice';
    else if (act === 1) this.stage = 'gates';
    else if (act === 2 || act === 3) this.stage = 'combat';
    else this.stage = 'island';
  }

  get gateCount(): number {
    return ACT1_GATES.length;
  }

  get lanternTotal(): number {
    return this.lanterns.length;
  }

  get allLanternsLit(): boolean {
    return this.lanternLitCount >= this.lanterns.length;
  }

  get activeConfig() {
    return this.act ? ACTS[this.act] : null;
  }

  /** Memperbarui posisi gerbang aktif dan berikutnya untuk Babak 1. */
  syncGates(time: number, storm: number, dragon: DragonMotion): void {
    if (this.stage !== 'gates') {
      this.hasNextGate = false;
      return;
    }
    this.fillGate(this.gateIndex, time, storm, dragon, this.gatePos, this.gateAxis);
    if (this.gateIndex + 1 < ACT1_GATES.length) {
      this.hasNextGate = true;
      this.fillGate(this.gateIndex + 1, time, storm, dragon, this.nextGatePos, this.nextGateAxis);
    } else {
      this.hasNextGate = false;
    }
  }

  stepGates(
    dt: number,
    time: number,
    storm: number,
    flight: Flight,
    dragon: DragonMotion,
    onGate: (index: number, at: Vector3) => void,
    onRoarStart: () => void,
  ): void {
    void dt;
    this.syncGates(time, storm, dragon);
    const d = flight.position.distanceTo(this.gatePos);
    if (d <= GATE_RADIUS + 1.2) {
      const idx = this.gateIndex;
      this.tmp.copy(this.gatePos);
      this.gateIndex += 1;
      onGate(idx, this.tmp);
      if (this.gateIndex >= ACT1_GATES.length) {
        this.stage = 'roar';
        this.roarPhase = 'silence';
        this.roarClock = 0;
        this.musicSilence = true;
        this.hasNextGate = false;
        dragon.setState('sink');
        onRoarStart();
      } else {
        this.syncGates(time, storm, dragon);
      }
    }
  }

  stepRoar(
    dt: number,
    dragon: DragonMotion,
    onEmerge: () => void,
    onAdvanceAct2: () => void,
  ): void {
    this.roarClock += dt;
    if (this.roarPhase === 'silence') {
      if (this.roarClock >= ACT1_SILENCE_SECONDS) {
        this.roarPhase = 'emerge';
        this.roarClock = 0;
        this.musicSilence = false;
        dragon.noShootRise = true;
        dragon.allowRise = true;
        dragon.riseMode = 'fire';
        dragon.setState('rise');
        onEmerge();
      }
    } else if (this.roarPhase === 'emerge') {
      if (this.roarClock >= ACT1_EMERGE_SECONDS) {
        dragon.noShootRise = false;
        this.roarPhase = 'none';
        onAdvanceAct2();
      }
    }
  }

  startHornFinale(dragon: DragonMotion): void {
    this.stage = 'hornFinale';
    dragon.finalStagger = true;
    dragon.allowRise = true;
    dragon.setState('stun');
    this.syncHornTarget(dragon);
  }

  syncHornTarget(dragon: DragonMotion): void {
    const head = dragon.points[0]!;
    this.hornTarget.set(head.x, head.y + HORN_TARGET_OFFSET_Y, head.z);
  }

  stepHornFinale(
    flight: Flight,
    dragon: DragonMotion,
    onStrike: (at: Vector3) => void,
  ): void {
    this.syncHornTarget(dragon);
    if (flight.dashing && flight.position.distanceTo(this.hornTarget) <= HORN_TARGET_RADIUS) {
      dragon.finalStagger = false;
      onStrike(this.hornTarget);
    }
  }

  stepIsland(
    dt: number,
    time: number,
    storm: number,
    flight: Flight,
    onLantern: (index: number, litCount: number, at: Vector3) => void,
    onFinish: () => void,
  ): void {
    this.islandClock += dt;
    this.islandRise = Math.min(1, this.islandClock / ACT4_RISE_DURATION);

    for (let i = 0; i < this.lanterns.length; i++) {
      if (this.lanterns[i] === 1) continue;
      boatPosition(i, time, storm, this.boatTmp);
      if (flight.position.distanceTo(this.boatTmp) <= LANTERN_RADIUS) {
        this.lanterns[i] = 1;
        this.lanternLitCount += 1;
        if (this.lanternLitCount >= this.lanterns.length && this.allLanternsLitAt === null) {
          this.allLanternsLitAt = this.islandClock;
        }
        onLantern(i, this.lanternLitCount, this.boatTmp);
      }
    }

    let bestD = Infinity;
    this.hasUnlitLantern = false;
    for (let i = 0; i < this.lanterns.length; i++) {
      if (this.lanterns[i] === 1) continue;
      boatPosition(i, time, storm, this.boatTmp);
      const d = flight.position.distanceToSquared(this.boatTmp);
      if (d < bestD) {
        bestD = d;
        this.nearestLanternPos.set(this.boatTmp.x, this.boatTmp.y + 2.5, this.boatTmp.z);
        this.hasUnlitLantern = true;
      }
    }

    const allLitDone = this.allLanternsLitAt !== null
      && this.islandClock >= Math.max(ACT4_DURATION, this.allLanternsLitAt + ACT4_AFTER_ALL_LIT);
    if (allLitDone || this.islandClock >= ACT4_MAX_DURATION) {
      this.stage = 'done';
      onFinish();
    }
  }

  private fillGate(
    index: number,
    time: number,
    storm: number,
    dragon: DragonMotion,
    posOut: Vector3,
    axisOut: Vector3,
  ): void {
    const spec = ACT1_GATES[Math.min(index, ACT1_GATES.length - 1)]!;
    if (spec.kind === 'dragonArch') {
      // Pilih puncak lengkung badan naga yang paling tinggi di atas air (ruas 20..115).
      let bestIdx = 50;
      let bestY = -Infinity;
      for (let i = 20; i <= Math.min(115, DRAGON.segments - 2); i += 2) {
        const y = dragon.points[i]!.y;
        if (y > bestY) {
          bestY = y;
          bestIdx = i;
        }
      }
      const p = dragon.points[bestIdx]!;
      const water = waveHeight(p.x, p.z, time, storm);
      posOut.set(p.x, Math.max(water + 10, p.y + 8.5), p.z);
      axisOut.subVectors(dragon.points[bestIdx + 1]!, dragon.points[bestIdx - 1]!).normalize();
      if (axisOut.lengthSq() < 1e-4) axisOut.set(1, 0, 0);
      return;
    }
    if (spec.kind === 'skim') {
      const water = waveHeight(spec.x, spec.z, time, storm);
      posOut.set(spec.x, water + spec.y, spec.z);
    } else {
      posOut.set(spec.x, spec.y, spec.z);
    }
    const yaw = spec.yaw ?? 0;
    axisOut.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  }
}
