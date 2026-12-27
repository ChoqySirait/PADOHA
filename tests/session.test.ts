import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DRAGON, FLIGHT } from '../src/config/tuning';
import { ControlState } from '../src/core/input';
import { Autopilot } from '../src/game/autopilot';
import { DragonMotion } from '../src/game/dragon-motion';
import { Flight } from '../src/game/flight';
import { Session, SessionEvents } from '../src/game/session';

const still = (): ControlState => ({ x: 0, y: 0, boost: false, dash: false, guard: false });
const log = (): { events: SessionEvents; names: string[] } => {
  const names: string[] = [];
  return {
    names,
    events: {
      dragon: (s) => names.push(`naga:${s}`), shot: () => names.push('tembak'), fireball: (k) => names.push(`api:${k}`),
      hurt: () => names.push('luka'), bound: (n) => names.push(`ikat:${n}`), dash: () => names.push('lesat'),
      bump: () => names.push('bentur'), phase: (p) => names.push(`fase:${p}`),
    },
  };
};

describe('Terbang', () => {
  it('Lesat menempuh jarak sama pada 30, 60, dan 144 Hz', () => {
    const run = (hz: number): number => {
      const f = new Flight();
      f.reset(0, 40, 0, 0);
      const start = f.position.z;
      for (let i = 0; i < hz; i++) f.step(1 / hz, { ...still(), dash: i === 0 }, i / hz, 1, null);
      return start - f.position.z;
    };
    expect(Math.abs(run(30) - run(60))).toBeLessThan(0.2);
    expect(Math.abs(run(144) - run(60))).toBeLessThan(0.2);
  });
  it('Angin tetap 0-100 dan burung tidak menembus air', () => {
    const f = new Flight();
    f.reset(0, 30, 0, 0);
    for (let i = 0; i < 3000; i++) {
      f.step(1 / 60, { ...still(), y: i % 400 < 300 ? -1 : 1, x: Math.sin(i / 50), boost: i % 200 < 150 }, i / 60, 1.8, null);
      expect(f.wind).toBeGreaterThanOrEqual(0);
      expect(f.wind).toBeLessThanOrEqual(FLIGHT.windMax);
      expect(f.position.y).toBeGreaterThan(-3);
    }
  });
  it('burung selalu kembali ke arena', () => {
    const f = new Flight();
    f.reset(0, 30, 0, 0);
    let far = 0;
    for (let i = 0; i < 60 * 60; i++) {
      f.step(1 / 60, { ...still(), boost: true }, i / 60, 1, null);
      far = Math.max(far, Math.hypot(f.position.x - FLIGHT.arenaX, f.position.z - FLIGHT.arenaZ));
    }
    expect(far).toBeLessThan(FLIGHT.arenaRadius + 70);
  });
});

describe('Naga', () => {
  it('jarak ruas wajar dan geraknya tanpa lompatan di semua keadaan', () => {
    let shots = 0;
    const d = new DragonMotion({ shoot: () => { shots += 1; }, enter: () => undefined });
    d.setState('swim');
    const prev = d.points.map((p) => p.clone());
    let maxJump = 0;
    let maxGap = 0;
    for (let i = 0; i < 60 * 90; i++) {
      d.step(1 / 60, new Vector3(Math.sin(i / 200) * 90, 20, -100));
      for (let k = 0; k < DRAGON.segments; k++) {
        if (i > 1) maxJump = Math.max(maxJump, d.points[k]!.distanceTo(prev[k]!));
        if (k > 0) maxGap = Math.max(maxGap, d.points[k]!.distanceTo(d.points[k - 1]!));
        prev[k]!.copy(d.points[k]!);
      }
    }
    expect(shots).toBeGreaterThan(6);
    expect(maxJump).toBeLessThan(1.6);
    expect(maxGap).toBeLessThan(DRAGON.spacing * 2.2);
  });
});

describe('Permainan utuh', () => {
  it('autopilot bisa mengikat tiga titik dan menang', () => {
    const { events, names } = log();
    const s = new Session(events);
    const bot = new Autopilot();
    const c = still();
    s.start(0, 16, 30, 0);
    for (let i = 0; i < 60 * 300 && s.phase === 'playing'; i++) s.step(1 / 60, bot.drive(s, c));
    expect(names).toContain('ikat:3');
    expect(s.phase).toBe('won');
  });
  it('pemain diam akhirnya diserang, terluka, dan bisa kalah', () => {
    const { events, names } = log();
    const s = new Session(events);
    s.start(0, 16, 30, 0);
    for (let i = 0; i < 60 * 400 && s.phase === 'playing'; i++) s.step(1 / 60, { ...still(), x: 0.35 });
    expect(names.filter((n) => n === 'tembak').length).toBeGreaterThan(5);
    expect(names).toContain('luka');
  });
  it('hasil simulasi sama untuk masukan yang sama', () => {
    const run = (): number[] => {
      const s = new Session(log().events);
      const bot = new Autopilot();
      const c = still();
      s.start(0, 16, 30, 0);
      for (let i = 0; i < 1500; i++) s.step(1 / 60, bot.drive(s, c));
      return s.flight.position.toArray();
    };
    expect(run()).toEqual(run());
  });
});
