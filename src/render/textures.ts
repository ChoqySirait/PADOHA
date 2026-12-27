import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three';
import { createRng } from '../core/rng';

function finish(data: Uint8Array, size: number, repeat: boolean): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Noise bernilai yang bisa diulang tanpa sambungan. */
function tileNoise(size: number, cells: number, rng: () => number): Float32Array {
  const grid = Float32Array.from({ length: cells * cells }, () => rng());
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = u - i;
      const b = v - j;
      const s = a * a * (3 - 2 * a);
      const t = b * b * (3 - 2 * b);
      const g = (p: number, q: number): number => grid[(q % cells) * cells + (p % cells)]!;
      out[y * size + x] = (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t;
    }
  }
  return out;
}

/**
 * RG = kemiringan riak dari puluhan gelombang acak searah angin, B = pola buih, A = tinggi.
 * Mipmap membuat air jauh tetap halus tanpa berkerlip.
 */
export function createWaterTexture(size = 256): DataTexture {
  const rng = createRng(11);
  const waves = Array.from({ length: 46 }, () => {
    const angle = (rng() - 0.5) * 2.5 + 0.7;
    const f = 2 + Math.pow(rng(), 1.6) * 26;
    const fx = Math.round(Math.cos(angle) * f);
    const fy = Math.round(Math.sin(angle) * f);
    const len = Math.max(1, Math.hypot(fx, fy));
    return { fx, fy, amp: 1 / Math.pow(len, 1.15), ph: rng() * Math.PI * 2 };
  });
  const h = new Float32Array(size * size);
  for (const w of waves) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        h[y * size + x]! += w.amp * (Math.exp(Math.sin(((w.fx * x + w.fy * y) / size) * Math.PI * 2 + w.ph) - 1) - 0.4658);
      }
    }
  }
  const n1 = tileNoise(size, 8, rng);
  const n2 = tileNoise(size, 21, rng);
  const n3 = tileNoise(size, 53, rng);
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number): number => h[((y + size) % size) * size + ((x + size) % size)]!;
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      data[i * 4] = byte(127.5 + (at(x + 1, y) - at(x - 1, y)) * 620);
      data[i * 4 + 1] = byte(127.5 + (at(x, y + 1) - at(x, y - 1)) * 620);
      // Buih berbentuk jaring: lubang-lubang di antara punggungan noise.
      const web = 1 - Math.abs(n1[i]! * 0.45 + n2[i]! * 0.35 + n3[i]! * 0.2 - 0.5) * 6;
      data[i * 4 + 2] = byte(255 * Math.max(0, web) * (0.55 + 0.45 * n3[i]!));
      data[i * 4 + 3] = byte(127.5 + h[i]! * 90);
    }
  }
  return finish(data, size, true);
}

/** Atlas 2x2 gumpalan asap: R = kepekatan, G = terang tepi, untuk debu, uap, dan percikan. */
export function createPuffTexture(size = 256): DataTexture {
  const rng = createRng(29);
  const half = size / 2;
  const n = [5, 11, 23, 47].map((c) => tileNoise(size, c, rng));
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = ((x % half) / half) * 2 - 1;
      const v = ((y % half) / half) * 2 - 1;
      const fbm = n[0]![i]! * 0.45 + n[1]![i]! * 0.28 + n[2]![i]! * 0.17 + n[3]![i]! * 0.1;
      const r = Math.hypot(u, v) + (fbm - 0.5) * 0.85;
      const edge = Math.max(0, 1 - Math.hypot(u, v));
      const d = Math.max(0, Math.min(1, (0.78 - r) * 1.7)) * Math.min(1, edge * 4);
      data[i * 4] = Math.round(255 * d * (0.55 + 0.45 * fbm * 1.6 > 1 ? 1 : 0.55 + 0.45 * fbm * 1.6));
      data[i * 4 + 1] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (fbm - 0.5) * 1.8 + v * 0.3)));
      data[i * 4 + 3] = 255;
    }
  }
  return finish(data, size, false);
}
