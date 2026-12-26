import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { WindingTracker } from '../src/game/winding';
import { waveHeight } from '../src/game/waves';
import { Spine } from '../src/game/spine';

const orbit = (w: WindingTracker, turns: number, r = 8, moving = false, steps = 120): number => {
  const axis = new Vector3(1, 0, 0);
  let p = 0;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * turns * Math.PI * 2;
    const c = new Vector3(moving ? i * 0.05 : 0, moving ? Math.sin(i * 0.1) : 0, 0);
    p = w.update(new Vector3(c.x, c.y + Math.cos(a) * r, Math.sin(a) * r), c, axis, 1 / 60);
  }
  return p;
};
describe('WindingTracker', () => {
  const make = () => new WindingTracker(4, 14, 10);
  it('satu putaran penuh mengikat, dua arah', () => {
    expect(orbit(make(), 1)).toBeCloseTo(1, 3);
    expect(orbit(make(), -1)).toBeCloseTo(1, 3);
  });
  it('setengah putaran belum mengikat', () => expect(orbit(make(), 0.5)).toBeCloseTo(0.5, 3));
  it('tetap benar saat naga bergerak', () => expect(orbit(make(), 1, 8, true)).toBeCloseTo(1, 3));
  it('bolak-balik tidak dihitung', () => {
    const w = make(); orbit(w, 0.4); const axis = new Vector3(1, 0, 0);
    for (let i = 60; i >= 0; i--) { const a = (i / 60) * 0.8 * Math.PI; w.update(new Vector3(0, Math.cos(a) * 8, Math.sin(a) * 8), new Vector3(), axis, 1 / 60); }
    expect(w.progress).toBeLessThan(0.01);
  });
  it('terlalu jauh tidak dihitung dan progres luruh', () => {
    expect(orbit(make(), 1, 30)).toBe(0);
    const w = make(); orbit(w, 0.5);
    for (let i = 0; i < 180; i++) w.update(new Vector3(0, 99, 0), new Vector3(), new Vector3(1, 0, 0), 1 / 60);
    expect(w.progress).toBe(0);
  });
});
it('ombak rata-rata mendekati nol', () => {
  let s = 0; const n = 40000;
  for (let i = 0; i < n; i++) s += waveHeight((i % 200) * 7.3, Math.floor(i / 200) * 5.1, 3);
  expect(Math.abs(s / n)).toBeLessThan(0.05);
});
it('jarak ruas naga konstan', () => {
  const s = new Spine(64, 2.5, new Vector3());
  for (let i = 0; i < 600; i++) s.update(new Vector3(Math.sin(i / 50) * 40, Math.sin(i / 30) * 8, i * 0.3));
  for (let i = 1; i < 64; i++) expect(s.points[i]!.distanceTo(s.points[i - 1]!)).toBeCloseTo(2.5, 5);
});
