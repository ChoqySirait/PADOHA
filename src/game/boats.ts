import { Vector3 } from 'three';
import { BOATS } from '../config/world';
import { waveHeight } from './waves';

/** Letak perahu ke-i yang hanyut pelan di danau. Logika murni, dipakai aturan dan gambar. */
export function boatPosition(i: number, time: number, storm: number, out: Vector3): Vector3 {
  const [bx, bz, yaw] = BOATS[i]!;
  const drift = Math.sin(time * 0.05 + i * 2.1) * 9;
  const x = bx + Math.sin(yaw) * drift;
  const z = bz + Math.cos(yaw) * drift;
  return out.set(x, waveHeight(x, z, time, storm), z);
}
