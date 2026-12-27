import { Vector3 } from 'three';
import { ControlState } from '../core/input';
import { Session } from './session';

/** Pemain otomatis untuk ?autopilot=1 dan tes: mengejar titik ikat dan menangkis bola api. */
export class Autopilot {
  private readonly to = new Vector3();

  drive(s: Session, out: ControlState): ControlState {
    const f = s.flight;
    const k = s.active;
    out.boost = out.dash = out.guard = false;
    if (k) {
      this.to.copy(k.center);
      this.to.y += k.radius + 5;
    } else {
      this.to.set(Math.cos(s.time * 0.25) * 70, 24, -110 + Math.sin(s.time * 0.25) * 70);
    }
    this.to.sub(f.position);
    const dist = this.to.length();
    const wantYaw = Math.atan2(this.to.x, -this.to.z);
    const dy = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
    const wantPitch = Math.asin(Math.max(-1, Math.min(1, this.to.y / Math.max(dist, 1))));
    out.x = Math.max(-1, Math.min(1, dy * 2));
    out.y = Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.5));
    if (k && dist < 40) out.boost = true;
    for (const b of s.fireballs.items) {
      if (b.active && !b.returned && b.position.distanceTo(f.position) < 9) out.guard = true;
    }
    return out;
  }
}
