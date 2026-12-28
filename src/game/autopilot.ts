import { Vector3 } from 'three';
import { ATTACKS } from '../config/tuning';
import { ControlState } from '../core/input';
import { Session } from './session';

/** Pemain otomatis untuk ?autopilot=1 dan tes: mengejar titik ikat, menangkis, dan menghindari serangan. */
export class Autopilot {
  private readonly to = new Vector3();

  drive(s: Session, out: ControlState): ControlState {
    const f = s.flight;
    const k = s.active;
    out.boost = out.dash = out.guard = false;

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

    this.to.sub(f.position);
    const dist = this.to.length();
    const wantYaw = Math.atan2(this.to.x, -this.to.z);
    const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
    const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
    out.x = Math.max(-1, Math.min(1, dy * 2));
    out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.5));
    if (k && dist < 40 && vortex.phase === 'idle') out.boost = true;
    for (const b of s.fireballs.items) {
      if (b.active && !b.returned && b.position.distanceTo(f.position) < 9) out.guard = true;
    }
    return out;
  }
}
