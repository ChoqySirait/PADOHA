import { Vector3 } from 'three';
import { ATTACKS, GEYSER } from '../config/tuning';
import { ISLAND } from '../config/world';
import { ControlState } from '../core/input';
import { Session } from './session';
import { waveHeight } from './waves';

/** Pemain otomatis untuk ?autopilot=1 dan tes: mengejar titik ikat, menangkis, dan menghindari serangan. */
export class Autopilot {
  private readonly to = new Vector3();

  drive(s: Session, out: ControlState): ControlState {
    const f = s.flight;
    const c = s.campaign;
    out.boost = out.dash = out.guard = false;
    out.gust = false;
    out.blaze = false;

    if (c.stage === 'gates') {
      this.to.copy(c.gatePos).sub(f.position);
      const dist = this.to.length();
      const wantYaw = Math.atan2(this.to.x, -this.to.z);
      const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
      out.x = Math.max(-1, Math.min(1, dy * 2.2));
      out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.8));
      out.boost = dist > 28 && f.wind > 30;
      return out;
    }
    if (c.stage === 'roar') {
      this.to.set(Math.cos(s.time * 0.25) * 90, 26, -135 + Math.sin(s.time * 0.25) * 90).sub(f.position);
      const dist = this.to.length();
      const wantYaw = Math.atan2(this.to.x, -this.to.z);
      const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
      out.x = Math.max(-1, Math.min(1, dy * 2));
      out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.5));
      return out;
    }
    if (c.stage === 'island') {
      if (c.hasUnlitLantern) {
        this.to.copy(c.nearestLanternPos);
        const water = waveHeight(this.to.x, this.to.z, s.time, s.storm);
        this.to.y = Math.max(this.to.y, water + 4.5);
        const midX = (f.position.x + this.to.x) * 0.5 - ISLAND.x;
        const midZ = (f.position.z + this.to.z) * 0.5 - ISLAND.z;
        const birdIslandDist = Math.hypot(f.position.x - ISLAND.x, f.position.z - ISLAND.z);
        if (c.islandRise > 0.2 && (Math.hypot(midX, midZ) < ISLAND.radius + 14 || birdIslandDist < ISLAND.radius + 14)) {
          this.to.y = Math.max(this.to.y, ISLAND.height * c.islandRise + 10);
        }
      } else {
        this.to.set(Math.cos(s.time * 0.22) * 115, 28, -135 + Math.sin(s.time * 0.22) * 115);
      }
      this.to.sub(f.position);
      const dist = this.to.length();
      const wantYaw = Math.atan2(this.to.x, -this.to.z);
      const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
      out.x = Math.max(-1, Math.min(1, dy * 2.2));
      out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.6));
      out.boost = c.hasUnlitLantern && dist > 30 && f.wind > 25;
      return out;
    }
    if (c.stage === 'hornFinale') {
      this.to.copy(c.hornTarget).sub(f.position);
      const dist = this.to.length();
      const wantYaw = Math.atan2(this.to.x, -this.to.z);
      const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
      out.x = Math.max(-1, Math.min(1, dy * 2.4));
      out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.8));
      out.boost = dist > 18;
      if (dist < 24 && Math.abs(dy) < 0.35) out.dash = true;
      return out;
    }

    const k = s.active;

    const vortex = s.attacks.vortex;
    const vDist = Math.hypot(f.position.x - vortex.x, f.position.z - vortex.z);
    if (vortex.phase !== 'idle' && vDist < ATTACKS.vortexRadius + 8) {
      const dx = f.position.x - vortex.x;
      const dz = f.position.z - vortex.z;
      const len = Math.max(1e-3, Math.hypot(dx, dz));
      this.to.set(f.position.x + (dx / len) * 50, Math.max(20, f.position.y + 4), f.position.z + (dz / len) * 50);
      out.boost = true;
    } else if (k) {
      this.to.copy(k.center);
      this.to.y += k.radius + 5;
    } else {
      this.to.set(Math.cos(s.time * 0.25) * 70, 24, -110 + Math.sin(s.time * 0.25) * 70);
    }

    if (s.dragon.state === 'slam' || s.attacks.quake.active) {
      if (this.to.y < 14) this.to.y = 14;
    }
    const tail = s.attacks.tail;
    if (tail.phase !== 'idle') {
      const tailDist = f.position.distanceTo(s.dragon.points[ATTACKS.tailBase]!);
      if (tailDist < 65) {
        if (this.to.y < 16) this.to.y = 16;
        if (tail.phase === 'sweep' && tailDist < 28) out.dash = true;
      }
    }

    const avoidR = GEYSER.autopilotAvoidRadius;
    for (const g of s.geysers.items) {
      if (g.phase === 'idle') continue;
      const dx = f.position.x - g.x;
      const dz = f.position.z - g.z;
      const gd = Math.hypot(dx, dz);
      const sx = this.to.x - f.position.x;
      const sz = this.to.z - f.position.z;
      const segLenSq = sx * sx + sz * sz;
      const t = segLenSq > 1e-4 ? Math.max(0, Math.min(1, ((g.x - f.position.x) * sx + (g.z - f.position.z) * sz) / segLenSq)) : 0;
      const closestX = f.position.x + sx * t - g.x;
      const closestZ = f.position.z + sz * t - g.z;
      const closestDist = Math.hypot(closestX, closestZ);
      if (gd < avoidR + 6 || (gd < 48 && closestDist < avoidR + 2)) {
        const len = Math.max(1e-3, gd);
        const nx = dx / len;
        const nz = dz / len;
        if (gd < avoidR + 2) {
          this.to.set(g.x + nx * (avoidR + 8), Math.max(this.to.y, 18), g.z + nz * (avoidR + 8));
          out.boost = true;
        } else {
          const tx = -nz;
          const tz = nx;
          const side = tx * (this.to.x - g.x) + tz * (this.to.z - g.z) >= 0 ? 1 : -1;
          this.to.set(g.x + tx * side * (avoidR + 6), Math.max(this.to.y, 18), g.z + tz * side * (avoidR + 6));
        }
        break;
      }
    }

    this.to.sub(f.position);
    const dist = this.to.length();
    const wantYaw = Math.atan2(this.to.x, -this.to.z);
    const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
    const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
    out.x = Math.max(-1, Math.min(1, dy * 2));
    out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.5));
    if (k && dist < 40 && vortex.phase === 'idle') {
      out.boost = true;
      if (s.skills.blazeReady) out.blaze = true;
    }
    for (const b of s.fireballs.items) {
      if (b.active && !b.returned && b.position.distanceTo(f.position) < 9) out.guard = true;
    }
    return out;
  }
}
