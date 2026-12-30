import { PerspectiveCamera, Vector3 } from 'three';
import { Session } from '../game/session';
import { waveHeight } from '../game/waves';

export type CameraMode = 'title' | 'to-play' | 'play' | 'to-title' | 'photo' | 'from-photo';

const ease = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Kamera judul, transisi tanpa potongan, dan kamera pengejar berpegas. */
export class CameraRig {
  readonly camera: PerspectiveCamera;
  private mode: CameraMode;
  private t = 0;
  private duration = 2.4;
  private reduced = false;
  private baseFov: number;
  private kick = 0;
  private roll = 0;
  private readonly pos = new Vector3();
  private readonly look = new Vector3();
  private readonly fromPos = new Vector3();
  private readonly fromLook = new Vector3();
  private readonly titlePos = new Vector3();
  private readonly titleLook = new Vector3();
  private readonly playPos = new Vector3();
  private readonly playLook = new Vector3();
  private readonly tmp = new Vector3();
  private readonly out = new Vector3();
  private readonly aimDir = new Vector3();
  private readonly lookDir = new Vector3();
  private readonly photoAnchor = new Vector3();
  private readonly photoOffset = new Vector3();
  private readonly photoTarget = new Vector3();
  private photoYaw = 0;
  private photoPitch = 0.25;
  private photoDist = 14;
  private aimPeek = 0;
  private shift = 12;

  constructor(mode: CameraMode, fov: number) {
    this.camera = new PerspectiveCamera(fov, 1, 0.4, 3000);
    this.baseFov = fov;
    this.mode = mode;
  }

  get currentMode(): CameraMode {
    return this.mode;
  }

  setFov(fov: number): void {
    this.baseFov = fov;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  startPlay(): void {
    this.begin('to-play', 2.4);
  }

  returnToTitle(): void {
    if (this.mode === 'title' || this.mode === 'to-title') return;
    this.begin('to-title', 2.0);
  }

  enterPhoto(birdPos: Vector3): void {
    this.photoAnchor.copy(birdPos);
    this.photoOffset.set(0, 0, 0);
    this.out.subVectors(this.pos, birdPos);
    const len = this.out.length();
    if (len < 1e-3) {
      this.photoYaw = 0;
      this.photoPitch = 0.28;
      this.photoDist = 14;
    } else {
      this.photoDist = Math.max(4, Math.min(60, len));
      this.photoYaw = Math.atan2(this.out.x, this.out.z);
      this.photoPitch = Math.max(-1.25, Math.min(1.35, Math.asin(Math.max(-1, Math.min(1, this.out.y / len)))));
    }
    this.mode = 'photo';
  }

  orbitPhoto(dYaw: number, dPitch: number): void {
    this.photoYaw += dYaw;
    this.photoPitch = Math.max(-1.25, Math.min(1.35, this.photoPitch + dPitch));
  }

  zoomPhoto(delta: number): void {
    this.photoDist = Math.max(4, Math.min(60, this.photoDist + delta));
  }

  panPhoto(rightAmount: number, forwardAmount: number, dt: number): void {
    if (rightAmount === 0 && forwardAmount === 0) return;
    const speed = 22 * dt;
    const sy = Math.sin(this.photoYaw);
    const cy = Math.cos(this.photoYaw);
    // Right: (cos, -sin), forward toward target: (-sin, -cos)
    this.photoOffset.x += (cy * rightAmount - sy * forwardAmount) * speed;
    this.photoOffset.z += (-sy * rightAmount - cy * forwardAmount) * speed;
    const len = this.photoOffset.length();
    if (len > 30) this.photoOffset.multiplyScalar(30 / len);
  }

  exitPhoto(): void {
    if (this.mode !== 'photo') return;
    this.begin('from-photo', 0.75);
  }

  update(dt: number, s: Session, birdPos: Vector3, time: number, shake: number, simRunning = true): void {
    const f = s.flight;
    const drift = this.reduced ? 0 : 1;
    this.titlePos.set(-20 + Math.sin(time * 0.16) * 3 * drift, 5.2 + Math.sin(time * 0.23) * 0.7 * drift, 8);
    this.titlePos.y += waveHeight(this.titlePos.x, this.titlePos.z, time, s.storm) * 0.35;
    this.titleLook.set(-19 + Math.sin(time * 0.11) * 1.5 * drift, 16, -52);

    if (simRunning) {
      // Pengejar: tertinggal saat cepat, melihat ke depan burung; saat melilit melihat ke titik ikat.
      const orbit = f.orbiting && s.active ? 1 : 0;
      const back = 8.6 + (f.speed - 26) * 0.055 + (f.dashing ? 3 : 0) + orbit * 6;
      this.tmp.copy(birdPos).addScaledVector(f.forward, -back);
      this.tmp.y += 3.7 - f.forward.y * 1.6 + orbit * 2.5;
      if (orbit && s.active) {
        this.out.subVectors(birdPos, s.active.center).normalize();
        this.tmp.addScaledVector(this.out, 7);
      }
      const water = waveHeight(this.tmp.x, this.tmp.z, time, s.storm);
      this.tmp.y = Math.max(this.tmp.y, water + 1.5);
      const follow = this.mode === 'play' ? 1 - Math.exp(-(orbit ? 6 : 9.5) * dt) : 1;
      this.avoidDragon(s, this.tmp);
      this.playPos.lerp(this.tmp, follow);
      this.avoidDragon(s, this.playPos);
      this.tmp.copy(birdPos).addScaledVector(f.forward, 16);
      this.tmp.y += 1.2;
      if (orbit && s.active) this.tmp.lerp(s.active.center, 0.7);
      this.playLook.lerp(this.tmp, this.mode === 'play' ? 1 - Math.exp(-(orbit ? 7 : 12) * dt) : 1);
      if (this.playPos.y < water + 1.2) this.playPos.y = water + 1.2;

      // Saat naga membidik dari luar layar, geser pandangan paling banyak 12 derajat tanpa mengubah arah terbang.
      // Kemunculan pertama naga ditoleh penuh oleh kamera; kendali terbang tidak berubah.
      const reveal = s.phase === 'playing' && s.campaign.stage === 'roar' && s.campaign.roarPhase === 'emerge';
      const wantPeek = this.mode === 'play' && (reveal || s.dragon.state === 'aim') ? 1 : 0;
      this.aimPeek += (wantPeek - this.aimPeek) * (1 - Math.exp(-(reveal ? 3 : 5) * dt));
      this.tmp.copy(this.playLook);
      if (this.aimPeek > 0.01) {
        this.lookDir.subVectors(this.playLook, this.playPos).normalize();
        this.aimDir.subVectors(s.dragon.points[0]!, this.playPos).normalize();
        const dot = Math.max(-1, Math.min(1, this.lookDir.dot(this.aimDir)));
        const angle = Math.acos(dot);
        const halfFov = ((this.baseFov * 0.52) * Math.PI) / 180;
        if (angle > halfFov) {
          this.shift += ((reveal ? 80 : 12) - this.shift) * (1 - Math.exp(-3 * dt));
          const maxShift = (this.shift * Math.PI) / 180;
          const frac = Math.min(1, maxShift / Math.max(angle, 1e-4)) * this.aimPeek;
          const dist = this.playLook.distanceTo(this.playPos);
          this.lookDir.lerp(this.aimDir, frac).normalize();
          this.tmp.copy(this.playPos).addScaledVector(this.lookDir, dist);
        }
      }
    }

    if (this.mode === 'photo') {
      this.photoTarget.copy(this.photoAnchor).add(this.photoOffset);
      const targetWater = waveHeight(this.photoTarget.x, this.photoTarget.z, time, s.storm);
      if (this.photoTarget.y < targetWater + 1.0) this.photoTarget.y = targetWater + 1.0;
      const cosP = Math.cos(this.photoPitch);
      this.pos.set(
        this.photoTarget.x + Math.sin(this.photoYaw) * cosP * this.photoDist,
        this.photoTarget.y + Math.sin(this.photoPitch) * this.photoDist,
        this.photoTarget.z + Math.cos(this.photoYaw) * cosP * this.photoDist,
      );
      const camWater = waveHeight(this.pos.x, this.pos.z, time, s.storm);
      if (this.pos.y < camWater + 1.2) this.pos.y = camWater + 1.2;
      this.look.copy(this.photoTarget);
    } else if (this.mode === 'from-photo') {
      this.t = Math.min(1, this.t + dt / this.duration);
      const k = ease(this.t);
      this.pos.lerpVectors(this.fromPos, this.playPos, k);
      this.look.lerpVectors(this.fromLook, this.playLook, k);
      const camWater = waveHeight(this.pos.x, this.pos.z, time, s.storm);
      if (this.pos.y < camWater + 1.2) this.pos.y = camWater + 1.2;
      if (this.t >= 1) this.mode = 'play';
    } else if (this.mode === 'to-play' || this.mode === 'to-title') {
      this.t = Math.min(1, this.t + dt / this.duration);
      const k = ease(this.t);
      const play = this.mode === 'to-play';
      this.pos.lerpVectors(this.fromPos, play ? this.playPos : this.titlePos, k);
      this.look.lerpVectors(this.fromLook, play ? this.tmp : this.titleLook, k);
      if (this.t >= 1) this.mode = play ? 'play' : 'title';
    } else if (this.mode === 'play') {
      if (simRunning) {
        this.pos.copy(this.playPos);
        this.look.copy(this.tmp);
      }
    } else {
      this.pos.copy(this.titlePos);
      this.look.copy(this.titleLook);
    }

    const playing = this.mode === 'play';
    const inPhoto = this.mode === 'photo' || this.mode === 'from-photo';
    const wantKick = playing && simRunning && !this.reduced ? (f.dashing ? 16 : f.boosting && !f.orbiting ? 10 : 0) : 0;
    if (inPhoto) {
      this.kick += (0 - this.kick) * (1 - Math.exp(-6 * dt));
    } else if (simRunning) {
      this.kick += (wantKick - this.kick) * (1 - Math.exp(-(wantKick > this.kick ? 9 : 3.5) * dt));
    }
    const fov = this.baseFov + this.kick + (playing || inPhoto ? 4 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const amount = this.reduced || inPhoto || !simRunning ? 0 : shake * shake;
    this.camera.position.copy(this.pos);
    this.camera.position.x += Math.sin(time * 61) * amount * 0.6;
    this.camera.position.y += Math.sin(time * 73 + 1) * amount * 0.6;
    if (inPhoto) {
      this.roll += (0 - this.roll) * (1 - Math.exp(-8 * dt));
    } else if (simRunning) {
      this.roll += ((playing && !this.reduced ? -f.roll * 0.3 : 0) - this.roll) * (1 - Math.exp(-5 * dt));
    }
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
    this.camera.rotateZ(inPhoto ? 0 : this.roll + Math.sin(time * 47) * amount * 0.03);
  }

  /** Kamera tidak pernah masuk ke badan atau kepala naga. */
  private avoidDragon(s: Session, p: Vector3): void {
    const pts = s.dragon.points;
    for (let i = 0; i < pts.length; i += 2) {
      const min = i < 8 ? 9.5 : 6.6;
      this.out.subVectors(p, pts[i]!);
      const d = this.out.length();
      if (d < min && d > 1e-3) p.addScaledVector(this.out, (min - d) / d);
    }
    this.out.copy(pts[0]!).addScaledVector(s.dragon.look, 6).sub(p).negate();
    const d = this.out.length();
    if (d < 8 && d > 1e-3) p.addScaledVector(this.out, (8 - d) / d);
  }

  private begin(mode: CameraMode, duration: number): void {
    this.fromPos.copy(this.pos);
    this.fromLook.copy(this.look);
    this.duration = this.reduced ? 0.5 : duration;
    this.t = 0;
    this.mode = mode;
  }
}
