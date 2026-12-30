import {
  ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, FloatType, InstancedMesh, Matrix4, Mesh, NearestFilter,
  RGBAFormat, Scene, ShaderMaterial, Vector3, Vector4,
} from 'three';
import { DragonDetailConfig } from '../config/graphics';
import { KNOT_SEGMENTS } from '../config/tuning';
import { DragonMotion } from '../game/dragon-motion';
import { bodyRadius } from '../game/session';
import { SharedUniforms } from './atmosphere';
import { DragonHair } from './dragon-hair';
import { DragonHead, buildDragonHead } from './dragon-head';
import { BODY_FRAG, HEAD_FRAG, HEAD_VERT } from './dragon-skin';
import { SPINE_GLSL, SPINE_SEGMENTS } from './spine';

const BODY_VERT = /* glsl */ `
${SPINE_GLSL}
varying vec3 vW, vN, vT;
varying vec2 vUv2;
varying float vSpike;
void main() {
  float u = uv.y;
  vec3 c, t, n, b;
  float r;
  frame(u, c, t, n, b, r);
  float a = uv.x * 6.2831853;
  vec3 o = n * cos(a) * 1.08 + b * sin(a) * 0.92;
  vN = normalize(n * cos(a) / 1.08 + b * sin(a) / 0.92);
  vT = t;
  vW = c + o * r;
  vUv2 = uv.yx;
  vSpike = 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

function spikeVert(count: number): string {
  return /* glsl */ `
${SPINE_GLSL}
varying vec3 vW, vN, vT;
varying vec2 vUv2;
varying float vSpike;
void main() {
  float id = float(gl_InstanceID);
  float side = mod(id, 3.0) - 1.0;
  float u = 0.03 + id / ${count}.0 * 0.94;
  vec3 c, t, n0, b0;
  float r;
  frame(u, c, t, n0, b0, r);
  float lean = side * 0.42;
  vec3 n = n0 * cos(lean) + b0 * sin(lean), b = b0 * cos(lean) - n0 * sin(lean);
  float s = r * (side == 0.0 ? 0.92 : 0.46) * (0.8 + 0.25 * sin(id * 2.1));
  vec3 p = position;
  vec3 l = b * p.x * s * 0.34 + n * (p.y * s * 1.2 + r * 0.95) + t * (p.z * s * 1.15 + p.y * p.y * s * 1.15);
  vW = c + l;
  vN = normalize(b * normal.x * 2.2 + n * normal.y * 0.6 + t * normal.z);
  vT = t;
  vUv2 = vec2(u, p.y);
  vSpike = 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
}

/** Menggambar naga dari titik-titik DragonMotion. */
export class PadohaDragon {
  readonly spineTexture: DataTexture;
  /** xz = tempat badan menembus air, z = jari-jari, w = kekuatan */
  readonly crossings: Vector4[] = Array.from({ length: 8 }, () => new Vector4(0, 0, 1, 0));
  readonly crossingRising: boolean[] = new Array<boolean>(8).fill(false);
  readonly uFire = { value: Array.from({ length: 4 }, () => new Vector4()) };

  private readonly data = new Float32Array(SPINE_SEGMENTS * 2 * 4);
  private readonly interpPoints: Vector3[] = Array.from({ length: SPINE_SEGMENTS }, () => new Vector3());
  private readonly interpLook = new Vector3(0, 0, 1);
  private readonly nor = Array.from({ length: SPINE_SEGMENTS }, () => new Vector3(0, 1, 0));
  private readonly tan = new Vector3();
  private readonly uKnots = { value: KNOT_SEGMENTS.map((s) => new Vector4(s / (SPINE_SEGMENTS - 1), 0, 0, 0)) };
  private readonly uHeat = { value: 1 };
  private readonly uCharge = { value: 0 };
  private readonly uSpine: { value: DataTexture };
  private readonly head: DragonHead;
  private readonly headMat: ShaderMaterial;
  private readonly hair: DragonHair;
  private blink = 0;
  private nextBlink = 3;
  private bodyGeo: CylinderGeometry;
  private readonly bodyMat: ShaderMaterial;
  private readonly body: Mesh;
  private readonly spikeGeo = new ConeGeometry(0.5, 1, 7, 6).translate(0, 0.5, 0);
  private spikeMat: ShaderMaterial;
  private spikes: InstancedMesh;
  private readonly mat = new Matrix4();
  private readonly up = new Vector3();
  private readonly zero = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly shared: SharedUniforms,
    private readonly uBird: { value: Vector3 },
    private detail: DragonDetailConfig,
  ) {
    this.spineTexture = new DataTexture(this.data, SPINE_SEGMENTS, 2, RGBAFormat, FloatType);
    this.spineTexture.minFilter = this.spineTexture.magFilter = NearestFilter;
    this.uSpine = { value: this.spineTexture };

    this.bodyGeo = new CylinderGeometry(1, 1, 1, detail.bodyRadial, detail.bodyHeight, true);
    this.bodyMat = this.skin(BODY_VERT, BODY_FRAG);
    this.body = new Mesh(this.bodyGeo, this.bodyMat);
    this.body.frustumCulled = false;
    this.spikeMat = this.skin(spikeVert(detail.spikeCount), BODY_FRAG);
    this.spikes = this.makeSpikes(detail.spikeCount);
    this.headMat = this.skin(HEAD_VERT, HEAD_FRAG);
    this.head = buildDragonHead(this.headMat);
    this.head.group.scale.setScalar(1.18);
    this.hair = new DragonHair(scene, shared, this.skinUniforms());
    scene.add(this.body, this.spikes, this.head.group);
  }

  update(motion: DragonMotion, time: number, dt: number, knotSegments?: readonly number[], alpha = 1): void {
    const pts = this.interpPoints;
    const n = SPINE_SEGMENTS;
    for (let i = 0; i < n; i++) {
      pts[i]!.lerpVectors(motion.prevPoints[i]!, motion.points[i]!, alpha);
    }
    this.interpLook.lerpVectors(motion.prevLook, motion.look, alpha).normalize();
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i]!;
      this.tan.subVectors(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
      const up = this.nor[i]!;
      if (i === 0) up.set(0, 1, 0);
      else {
        up.copy(this.nor[i - 1]!);
        up.y += 0.3 * (1 - Math.abs(this.tan.y));
      }
      up.addScaledVector(this.tan, -up.dot(this.tan)).normalize();
      const o = i * 4;
      // Napas mengembang-kempis, dan gumpalan api yang naik di kerongkongan saat membidik.
      const breath = 1 + Math.sin(time * 1.25 - i * 0.16) * 0.022 * (1 - i / n);
      const gulp = motion.state === 'aim' || motion.state === 'fire' ? Math.exp(-((i - (1 - this.uCharge.value) * 26 - 2) ** 2) / 14) * 0.24 : 0;
      const r = bodyRadius(i / (n - 1)) * (breath + gulp);
      this.data[o] = p.x;
      this.data[o + 1] = p.y;
      this.data[o + 2] = p.z;
      this.data[o + 3] = r;
      const q = (n + i) * 4;
      this.data[q] = up.x;
      this.data[q + 1] = up.y;
      this.data[q + 2] = up.z;
      if (i > 0 && hits < this.crossings.length) {
        const a = pts[i - 1]!;
        if (a.y > 0 !== p.y > 0) {
          const f = a.y / (a.y - p.y);
          this.crossings[hits]!.set(a.x + (p.x - a.x) * f, a.z + (p.z - a.z) * f, r, 1);
          this.crossingRising[hits] = a.y > 0;
          hits += 1;
        }
      }
    }
    for (let i = hits; i < this.crossings.length; i++) this.crossings[i]!.w = 0;
    this.spineTexture.needsUpdate = true;

    const g = this.head.group;
    g.position.copy(pts[0]!).addScaledVector(this.interpLook, 0.6);
    this.up.set(0, 1, 0);
    this.mat.lookAt(this.zero, this.interpLook, this.up);
    g.quaternion.setFromRotationMatrix(this.mat);
    this.head.jaw.rotation.x = -motion.jaw * 0.62;
    this.uCharge.value = motion.charge;
    this.head.maw.uniforms.uCharge!.value = 0.12 + motion.charge * 0.95;
    this.head.maw.uniforms.uTime!.value = time;
    const alive = motion.state === 'calm' ? 0 : motion.state === 'stun' ? 0.35 : 1;
    const k = 1 - Math.exp(-2.5 * dt);
    this.uHeat.value += ((alive === 1 ? 1 + motion.charge * 0.8 : alive) - this.uHeat.value) * k;
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.nextBlink = 2.2 + (Math.sin(time * 13.7) * 0.5 + 0.5) * 4.5;
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 5.5);
    const shut = motion.state === 'calm' ? 0.72 : motion.state === 'stun' ? 0.45 : 0;
    this.head.eyes.uniforms.uLid!.value = Math.max(shut, Math.sin(this.blink * Math.PI));
    this.head.eyes.uniforms.uWide!.value += ((motion.state === 'aim' || motion.state === 'fire' ? 1 : 0) - this.head.eyes.uniforms.uWide!.value) * k;
    this.head.eyes.uniforms.uSky!.value.copy(this.shared.uHaze.value);
    this.hair.update(g.position, this.interpLook, time, dt);
    this.head.eyes.uniforms.uGlow!.value += (Math.max(0.03, alive) - this.head.eyes.uniforms.uGlow!.value) * k;
    this.uKnots.value.forEach((v, i) => {
      const seg = knotSegments?.[i];
      if (seg !== undefined) v.x = seg / (SPINE_SEGMENTS - 1);
      v.w += ((motion.boundMask[i] ? 1 : 0) - v.w) * k;
    });
  }

  applyDetail(detail: DragonDetailConfig): void {
    if (this.detail.bodyRadial !== detail.bodyRadial || this.detail.bodyHeight !== detail.bodyHeight) {
      this.bodyGeo.dispose();
      this.bodyGeo = new CylinderGeometry(1, 1, 1, detail.bodyRadial, detail.bodyHeight, true);
      this.body.geometry = this.bodyGeo;
    }
    if (this.detail.spikeCount !== detail.spikeCount) {
      this.scene.remove(this.spikes);
      this.spikes.dispose();
      this.spikeMat.dispose();
      this.spikeMat = this.skin(spikeVert(detail.spikeCount), BODY_FRAG);
      this.spikes = this.makeSpikes(detail.spikeCount);
      this.scene.add(this.spikes);
    }
    this.detail = detail;
  }

  dispose(): void {
    this.scene.remove(this.body, this.spikes, this.head.group);
    this.hair.dispose();
    this.bodyGeo.dispose();
    this.bodyMat.dispose();
    this.spikes.dispose();
    this.spikeGeo.dispose();
    this.spikeMat.dispose();
    this.headMat.dispose();
    this.head.eyes.dispose();
    this.head.maw.dispose();
    this.spineTexture.dispose();
    for (const g of this.head.geometries) g.dispose();
  }

  private makeSpikes(count: number): InstancedMesh {
    const m = new InstancedMesh(this.spikeGeo, this.spikeMat, count);
    m.frustumCulled = false;
    return m;
  }

  private skinUniforms() {
    return { uSpine: this.uSpine, uBird: this.uBird, uKnots: this.uKnots, uHeat: this.uHeat, uCharge: this.uCharge, uFire: this.uFire };
  }

  private skin(vertexShader: string, fragmentShader: string): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: { ...this.shared, ...this.skinUniforms() },
      side: DoubleSide,
      vertexShader,
      fragmentShader,
    });
  }
}
