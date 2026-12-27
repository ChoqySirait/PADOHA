import { BufferAttribute, BufferGeometry } from 'three';

export type Sdf = (x: number, y: number, z: number) => number;

export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Mengubah fungsi jarak menjadi mesh halus (naive surface nets) dengan normal dari gradien. */
export function meshFromSdf(
  sdf: Sdf, min: readonly [number, number, number], max: readonly [number, number, number], cell: number,
): BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const id = (x: number, y: number, z: number): number => (z * ny + y) * nx + x;
  const val = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) val[id(x, y, z)] = sdf(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell);
    }
  }
  const pos: number[] = [];
  const index: number[] = [];
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (let e = 0; e < 12; e++) {
          const axis = e >> 2;
          const u = e & 1;
          const v = (e >> 1) & 1;
          const a = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
          const b = axis === 0 ? [1, u, v] : axis === 1 ? [u, 1, v] : [u, v, 1];
          const va = val[id(x + a[0]!, y + a[1]!, z + a[2]!)]!;
          const vb = val[id(x + b[0]!, y + b[1]!, z + b[2]!)]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += a[0]! + (b[0]! - a[0]!) * t;
          sy += a[1]! + (b[1]! - a[1]!) * t;
          sz += a[2]! + (b[2]! - a[2]!) * t;
          count += 1;
        }
        if (count === 0) continue;
        cellVert[id(x, y, z)] = pos.length / 3;
        pos.push(min[0] + (x + sx / count) * cell, min[1] + (y + sy / count) * cell, min[2] + (z + sz / count) * cell);
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const s = val[id(x, y, z)]! < 0;
        if (s !== val[id(x + 1, y, z)]! < 0) {
          quad(cellVert[id(x, y - 1, z - 1)]!, cellVert[id(x, y, z - 1)]!, cellVert[id(x, y, z)]!, cellVert[id(x, y - 1, z)]!, !s);
        }
        if (s !== val[id(x, y + 1, z)]! < 0) {
          quad(cellVert[id(x - 1, y, z - 1)]!, cellVert[id(x - 1, y, z)]!, cellVert[id(x, y, z)]!, cellVert[id(x, y, z - 1)]!, !s);
        }
        if (s !== val[id(x, y, z + 1)]! < 0) {
          quad(cellVert[id(x - 1, y - 1, z)]!, cellVert[id(x, y - 1, z)]!, cellVert[id(x, y, z)]!, cellVert[id(x - 1, y, z)]!, !s);
        }
      }
    }
  }
  const nor = new Float32Array(pos.length);
  const e = cell * 0.7;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!;
    const y = pos[i + 1]!;
    const z = pos[i + 2]!;
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
    const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
    const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    nor[i] = gx / l;
    nor[i + 1] = gy / l;
    nor[i + 2] = gz / l;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}
