import { PerspectiveCamera, Vector3 } from 'three';
import { waveHeight } from '../game/waves';
import { SwallowAndRibbon } from './bird';

export type CameraMode = 'proof' | 'title' | 'to-play' | 'play' | 'to-title';

const quinticEase = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export class CameraRig {
  readonly camera: PerspectiveCamera;
  private mode: CameraMode;
  private transitionT = 0;
  private transitionDuration = 1.5;
  private reducedMotion = false;

  private readonly titlePos = new Vector3();
  private readonly titleLook = new Vector3();
  private readonly playPos = new Vector3();
  private readonly playLook = new Vector3();
  private readonly currentPos = new Vector3();
  private readonly currentLook = new Vector3();
  private readonly fromPos = new Vector3();
  private readonly fromLook = new Vector3();
  private readonly worldUp = new Vector3(0, 1, 0);

  constructor(initialMode: CameraMode, fov = 52) {
    this.camera = new PerspectiveCamera(fov, 1, 0.5, 3000);
    this.mode = initialMode;
  }

  get currentMode(): CameraMode {
    return this.mode;
  }

  setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 0.01) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  startPlay(): void {
    if (this.mode === 'play' || this.mode === 'to-play') return;
    this.fromPos.copy(this.currentPos);
    this.fromLook.copy(this.currentLook);
    this.transitionDuration = this.reducedMotion ? 0.35 : 1.55;
    this.transitionT = 0;
    this.mode = 'to-play';
  }

  returnToTitle(): void {
    if (this.mode === 'title' || this.mode === 'to-title' || this.mode === 'proof') return;
    this.fromPos.copy(this.currentPos);
    this.fromLook.copy(this.currentLook);
    this.transitionDuration = this.reducedMotion ? 0.35 : 1.35;
    this.transitionT = 0;
    this.mode = 'to-title';
  }

  step(dt: number): void {
    if (this.mode === 'to-play') {
      this.transitionT += dt / this.transitionDuration;
      if (this.transitionT >= 1) {
        this.transitionT = 1;
        this.mode = 'play';
      }
    } else if (this.mode === 'to-title') {
      this.transitionT += dt / this.transitionDuration;
      if (this.transitionT >= 1) {
        this.transitionT = 1;
        this.mode = 'title';
      }
    }
  }

  update(t: number, bird: SwallowAndRibbon, storm = 1): void {
    if (this.mode === 'proof') {
      this.currentPos.set(-9 + Math.sin(t * 0.1) * 3, 6.5 + waveHeight(-9, 12, t, storm) * 0.4, 12);
      this.currentLook.set(-7, 14.5, -50);
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // Bingkai judul: naga dan burung berada di tengah-kanan agar sisi kiri bersih untuk tipografi menu.
    const drift = this.reducedMotion ? 0 : 1;
    const tx = -16.5 + Math.sin(t * 0.22) * 2.4 * drift;
    const tz = 15.5 + Math.cos(t * 0.17) * 1.6 * drift;
    const ty = 7.4 + Math.sin(t * 0.31) * 0.55 * drift + waveHeight(tx, tz, t, storm) * 0.28;
    this.titlePos.set(tx, ty, tz);
    this.titleLook.set(-14.5 + Math.sin(t * 0.14) * 0.8 * drift, 13.8 + Math.cos(t * 0.19) * 0.4 * drift, -52);

    // Kamera bermain: turun mulus di belakang burung layang-layang yang sedang melilit naga.
    this.playPos
      .copy(bird.position)
      .addScaledVector(bird.forward, -10.5)
      .addScaledVector(bird.up, 3.0)
      .addScaledVector(this.worldUp, 1.4);
    if (this.playPos.y < 3.2) this.playPos.y = 3.2;

    this.playLook
      .copy(bird.position)
      .addScaledVector(bird.forward, 11.0)
      .addScaledVector(this.worldUp, 0.4);

    if (this.mode === 'title') {
      this.currentPos.copy(this.titlePos);
      this.currentLook.copy(this.titleLook);
    } else if (this.mode === 'play') {
      this.currentPos.copy(this.playPos);
      this.currentLook.copy(this.playLook);
    } else if (this.mode === 'to-play') {
      const k = quinticEase(this.transitionT);
      this.currentPos.lerpVectors(this.fromPos, this.playPos, k);
      this.currentLook.lerpVectors(this.fromLook, this.playLook, k);
    } else {
      const k = quinticEase(this.transitionT);
      this.currentPos.lerpVectors(this.fromPos, this.titlePos, k);
      this.currentLook.lerpVectors(this.fromLook, this.titleLook, k);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }
}
