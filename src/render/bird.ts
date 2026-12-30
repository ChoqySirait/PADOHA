import { DoubleSide, Euler, Mesh, Quaternion, Scene, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Session } from '../game/session';
import { SharedUniforms } from './atmosphere';
import { buildBird } from './bird-mesh';
import { BIRD_FRAG, BIRD_VERT } from './bird-skin';
import { LightTrail } from './trail';

const TAU = Math.PI * 2;
const approach = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Layang-layang: kepak bersela luncur, sayap melipat saat naik, dan pita cahaya di ekornya. */
export class SwallowAndRibbon {
  readonly uBird = { value: new Vector3() };
  private readonly geo = buildBird();
  private readonly mat: ShaderMaterial;
  private readonly mesh: Mesh;
  private readonly ribbon: LightTrail;
  private readonly tips: readonly LightTrail[];
  private readonly wings = [new Vector4(), new Vector4()] as const;
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly quat = new Quaternion();
  private readonly tmp = new Vector3();
  private phase = 0;
  private power = 1;
  private glide = 0;
  private beats = 0;
  private fold = 0;
  private lean = 0;
  private hurt = 0;
  private shown = true;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    this.mat = new ShaderMaterial({
      uniforms: {
        ...shared, uWingL: { value: this.wings[0] }, uWingR: { value: this.wings[1] }, uTail: { value: 0.4 }, uTailTwist: { value: 0 },
        uSpeed: { value: 0 }, uGuard: { value: 0 }, uHurt: { value: 0 }, uGlow: { value: 0 },
      },
      side: DoubleSide, vertexShader: BIRD_VERT, fragmentShader: BIRD_FRAG,
    });
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.scale.setScalar(1.22);
    scene.add(this.mesh);
    this.ribbon = new LightTrail(scene, 90, new Vector3(3.0, 1.35, 0.32), new Vector3(1.2, 0.20, 0.03));
    const air = new Vector3(0.55, 0.62, 0.72);
    this.tips = [0, 1].map(() => new LightTrail(scene, 18, air, air));
  }

  setVisible(v: boolean): void {
    this.shown = v;
    this.mesh.visible = v;
    if (!v) for (const t of [this.ribbon, ...this.tips]) t.mesh.visible = false;
  }

  flashHurt(): void {
    this.hurt = 1;
  }

  resetTrail(p: Vector3): void {
    for (const t of [this.ribbon, ...this.tips]) t.reset(p);
  }

  /** Mengembalikan true saat kepakan turun dimulai, untuk bunyi sayap. */
  update(s: Session, dt: number, position: Vector3, camera: Vector3): boolean {
    const f = s.flight;
    this.uBird.value.copy(position);

    // Kepak bersela luncur: beberapa kepakan, lalu sayap terbentang sesaat.
    const climbing = f.pitch > 0.12;
    const effort = f.dashing ? 0 : f.boosting ? 1 : climbing ? 0.9 : f.pitch < -0.15 ? 0 : 0.62;
    const mayGlide = !f.boosting && !climbing && !f.dashing;
    if (mayGlide && this.glide > 0) this.glide -= dt;
    else if (!mayGlide) this.glide = 0;
    const want = this.glide > 0 ? 0 : effort;
    this.power += (want - this.power) * approach(want > this.power ? 9 : 5, dt);
    const before = this.phase;
    // Kayuhan turun sedikit lebih lambat dan bertenaga daripada kayuhan naik.
    const down = Math.cos(this.phase) < 0;
    this.phase += dt * (6 + this.power * 14) * (down ? 0.88 : 1.16);
    const beat = Math.floor((before + Math.PI * 1.5) / TAU) !== Math.floor((this.phase + Math.PI * 1.5) / TAU);
    if (beat && mayGlide && ++this.beats >= 4 + (Math.floor(this.phase) % 3)) {
      this.beats = 0;
      this.glide = 0.7 + (Math.sin(this.phase * 7.3) * 0.5 + 0.5) * 0.9;
    }

    const wantFold = f.dashing ? 1 : f.pitch < -0.5 ? 0.62 : f.boosting ? 0.10 : 0;
    this.fold += (wantFold - this.fold) * approach(12, dt);
    this.lean += (f.roll - this.lean) * approach(9, dt);
    const amp = this.power * 0.86;
    const arm = Math.sin(this.phase);
    const hand = Math.sin(this.phase - 0.85);
    const vel = Math.cos(this.phase) * amp;
    const rising = Math.max(0, Math.cos(this.phase)) * amp;
    const still = 1 - this.power;
    this.wings.forEach((w, i) => {
      const side = i === 0 ? -1 : 1;
      const tilt = this.lean * side * 0.13 * still;
      const tremor = Math.sin(s.time * 5.1 + i * 2) * 0.018 * still;
      w.set(
        0.10 + arm * amp * 0.72 + tilt + tremor + this.fold * 0.05,
        0.02 + arm * amp * 0.78 + hand * amp * 0.62 + tilt * 1.6 + tremor * 2 - still * 0.10,
        Math.min(1, this.fold + rising * 0.46 + Math.max(0, this.lean * side) * 0.16),
        vel * 1.3 - still * 0.35,
      );
    });

    this.mesh.position.copy(position);
    this.mesh.position.y -= arm * amp * 0.10;
    this.euler.set(f.pitch + vel * 0.045, -f.yaw, -f.roll);
    this.quat.setFromEuler(this.euler);
    this.mesh.quaternion.slerp(this.quat, approach(22, dt));

    const blaze = s.skills.blazeActive;
    const u = this.mat.uniforms;
    const turn = Math.min(1, Math.abs(f.roll) * 0.9);
    const speed = Math.min(1.6, f.speed / 40);
    u.uTime!.value = s.time;
    u.uSpeed!.value = speed;
    u.uTail!.value += (Math.max(0.12, (f.dashing ? 0 : 0.30) + turn * 0.7 - (f.boosting ? 0.2 : 0)) - u.uTail!.value) * approach(8, dt);
    u.uTailTwist!.value = this.lean * -0.35;
    u.uGuard!.value += ((f.guarding ? 1.3 : 0) - u.uGuard!.value) * approach(18, dt);
    const wantGlow = blaze ? 1.5 : f.orbiting ? 0.75 : f.boosting || f.dashing ? 0.34 : 0.07;
    u.uGlow!.value += (wantGlow - u.uGlow!.value) * approach(5, dt);
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    u.uHurt!.value = this.hurt * (0.5 + 0.5 * Math.sin(s.time * 40));

    if (this.shown) this.updateTrails(s, dt, camera, blaze, turn);
    return beat && this.power > 0.3;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.ribbon.dispose();
    for (const t of this.tips) t.dispose();
  }

  private updateTrails(s: Session, dt: number, camera: Vector3, blaze: boolean, turn: number): void {
    const f = s.flight;
    const fast = f.boosting || f.dashing;
    const winding = s.active ? s.active.progress : 0;
    this.tmp.set(0, 0.02, 1.0).applyQuaternion(this.mesh.quaternion).add(this.mesh.position);
    const power = (f.orbiting ? 1.2 + winding * 0.8 : fast ? 0.85 : 0.36) + (blaze ? 1.1 : 0);
    this.ribbon.update(dt, s.time, this.tmp, camera, (f.orbiting ? 0.46 : 0.28) * (blaze ? 1.7 : 1), power);
    // Uap tipis di ujung sayap saat menikung tajam atau melesat.
    const mist = Math.max(fast ? 0.30 : 0, turn > 0.62 ? (turn - 0.62) * 1.1 : 0) * (1 - this.fold) * (f.dashing ? 1 : 1 - Math.min(1, this.power * 1.6));
    this.tips.forEach((t, i) => {
      const w = this.wings[i]!;
      const side = i === 0 ? -1 : 1;
      this.tmp.set(side * (0.62 + Math.cos(w.y) * 1.72), 0.08 + Math.sin(w.y) * 1.9, 0.12).multiplyScalar(1.22).applyQuaternion(this.mesh.quaternion).add(this.mesh.position);
      t.update(dt, s.time, this.tmp, camera, 0.16, mist * 0.42);
    });
  }
}
