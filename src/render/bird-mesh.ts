import { BufferAttribute, BufferGeometry } from 'three';
import { createRng } from '../core/rng';
import { meshFromSdf, smin } from './surface-nets';

/** Bagian burung pada atribut aRoot.z. */
export const PART = { body: 0, wing: 1, tail: 2 } as const;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Badan layang-layang: dada penuh, leher pendek, kepala pipih, paruh kecil. Moncong ke -Z. */
function bodySdf(x: number, y: number, z: number): number {
  const t = clamp01((z + 0.50) / 1.20);
  const r = 0.215 * Math.pow(Math.sin(Math.PI * (0.24 + t * 0.70)), 0.85) + 0.012;
  const chest = Math.exp(-((z + 0.18) ** 2) * 9) * 0.03;
  let d = Math.max(Math.hypot(x * 0.98, (y + 0.02 + chest) * 1.06) - r - chest * 0.4, Math.abs(z - 0.10) - 0.62);
  d = smin(d, Math.hypot(x * 0.96, (y - 0.035) * 1.12, (z + 0.63) * 0.90) - 0.158, 0.20);
  const b = clamp01((-z - 0.75) / 0.17);
  d = smin(d, Math.max(Math.hypot(x * 0.8, (y - 0.012) * 1.5) - 0.066 * (1 - b), Math.abs(z + 0.83) - 0.10), 0.045);
  return d;
}

/**
 * Setiap bulu adalah lembaran sendiri yang akarnya menempel di tulang sayap.
 * Kepakan, lipatan, dan lenturannya dihitung di vertex shader (bird-skin.ts).
 */
export function buildBird(): BufferGeometry {
  const rng = createRng(41);
  const body = meshFromSdf(bodySdf, [-0.34, -0.34, -1.0], [0.34, 0.34, 0.80], 0.028);
  const pos: number[] = Array.from(body.attributes.position!.array);
  const nor: number[] = Array.from(body.attributes.normal!.array);
  const root: number[] = [];
  const fea: number[] = [];
  const ang: number[] = [];
  const index: number[] = Array.from(body.index!.array);
  for (let i = 0; i < pos.length / 3; i++) {
    root.push(0, 1, PART.body, 0);
    fea.push(0, 0, 0, 0);
    ang.push(0, 0, 0, 0);
  }
  body.dispose();

  /** u = letak akar di tulang, row = 0 bulu terbang .. 4 bulu halus tepi depan, -1 bulu bawah. */
  const feather = (part: number, side: number, u: number, row: number, len: number, width: number, open: number, fold: number, lift: number, cuts: number): void => {
    const base = pos.length / 3;
    const seed = rng();
    for (let i = 0; i <= cuts; i++) {
      for (let j = -1; j <= 1; j++) {
        pos.push(0, 0, 0);
        nor.push(0, 1, 0);
        root.push(u, side, part, row);
        fea.push(i / cuts, j, len, width);
        ang.push(open, fold, lift, seed);
      }
    }
    for (let i = 0; i < cuts; i++) {
      for (let j = 0; j < 2; j++) {
        const a = base + i * 3 + j;
        index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    }
  };

  for (const s of [-1, 1]) {
    // Bulu primer: menempel di tangan, makin ke ujung makin panjang dan runcing.
    for (let i = 0; i < 10; i++) {
      const k = i / 9;
      feather(PART.wing, s, 0.52 + k * 0.48, 0, mix(0.66, 1.62, Math.pow(k, 0.85)), mix(0.115, 0.080, k), mix(1.16, 0.50, Math.pow(k, 0.8)), mix(1.42, 1.30, k), 0.004 - i * 0.0030, 9);
    }
    // Bulu sekunder: menempel di lengan bawah.
    for (let i = 0; i < 12; i++) {
      const k = i / 11;
      feather(PART.wing, s, k * 0.52, 0, mix(0.60, 0.64, k) + Math.sin(k * 9) * 0.012, 0.100, mix(1.56, 1.18, k), mix(1.55, 1.44, k), 0.010 - i * 0.0008, 6);
    }
    // Empat baris penutup atas yang saling menindih.
    const rows: readonly (readonly [number, number, number, number, number])[] = [
      [19, 0.40, 0.092, 0.022, 0.98], [17, 0.27, 0.080, 0.034, 0.96], [15, 0.175, 0.070, 0.044, 0.92], [15, 0.105, 0.062, 0.050, 0.90],
    ];
    rows.forEach(([n, len, wid, lift, reach], r) => {
      for (let i = 0; i < n; i++) {
        const k = (i + (r % 2) * 0.5) / n;
        feather(PART.wing, s, k * reach, r + 1, len * mix(1.05, 0.72, k) * mix(0.93, 1.07, rng()), wid * mix(1.1, 0.72, k), mix(1.54, 0.72, Math.pow(k, 1.5)), mix(1.55, 1.36, k), lift, 4);
      }
    });
    // Penutup bawah yang pucat, terlihat saat sayap terangkat.
    for (let i = 0; i < 15; i++) {
      const k = i / 15;
      feather(PART.wing, s, k * 0.95, -1, 0.34 * mix(1.05, 0.7, k), 0.105 * mix(1.1, 0.75, k), mix(1.54, 0.75, Math.pow(k, 1.5)), mix(1.55, 1.36, k), -0.020, 3);
    }
    // Ekor: enam bulu per sisi, yang terluar menjadi pita panjang.
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const long = i === 5 ? 1.72 : i === 4 ? 1.02 : 0.74 + k * 0.16;
      feather(PART.tail, s, k, 0, long, i === 5 ? 0.052 : 0.085, 0.03 + k * 0.40, 0.015 + k * 0.085, 0.012 - i * 0.004, i === 5 ? 12 : 6);
    }
    for (let i = 0; i < 5; i++) feather(PART.tail, s, i / 5, 1, 0.30, 0.085, 0.03 + (i / 5) * 0.34, 0.02 + (i / 5) * 0.08, 0.030, 3);
  }

  const g = new BufferGeometry();
  const set = (name: string, a: number[], n: number): void => {
    g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  };
  set('position', pos, 3);
  set('normal', nor, 3);
  set('aRoot', root, 4);
  set('aFea', fea, 4);
  set('aAng', ang, 4);
  g.setIndex(index);
  return g;
}
