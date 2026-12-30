import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from 'three';
import { createRng } from '../core/rng';
import { SharedUniforms } from './atmosphere';
import { SKIN_LIGHT_GLSL } from './dragon-skin';
import { SPINE_GLSL } from './spine';

const HAIRS = 210;
const LINKS = 14;

/** Surai: helai-helai sirip panjang di tengkuk yang terseret arus dan angin. */
const MANE_VERT = /* glsl */ `
${SPINE_GLSL}
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uDrag;
varying vec3 vW, vN; varying float vT, vSeed;
void main() {
  float t = uv.y, side = uv.x * 2.0 - 1.0;
  float u = 0.004 + pow(aSeed.x, 1.25) * 0.235;
  vec3 c, tn, n, b; float r;
  frame(u, c, tn, n, b, r);
  float a = (aSeed.y - 0.5) * 1.35;
  vec3 up = n * cos(a) + b * sin(a), acr = b * cos(a) - n * sin(a);
  float len = (3.4 + aSeed.z * 5.2) * (1.0 - 0.55 * smoothstep(0.13, 0.24, u)) * smoothstep(0.0, 0.02, u + 0.012);
  // Kedudukan melengkung ke belakang, lalu terseret dan mengombak seperti rumput laut.
  vec3 p = c + up * r * 0.93;
  vec3 dir = normalize(up * 0.75 + tn * 1.0);
  vec3 flow = uDrag * 0.9 + vec3(0.0, -0.30, 0.0) + tn * 0.55;
  float w = uTime * (1.5 + aSeed.w * 0.8) + aSeed.w * 30.0;
  vec3 sway = acr * sin(w - t * 4.2) * 0.42 + up * sin(w * 0.7 - t * 3.1 + 1.7) * 0.26;
  p += dir * len * t * (1.0 - 0.30 * t) + (flow + sway) * len * t * t * 0.62;
  vec3 along = normalize(dir * (1.0 - 0.6 * t) + (flow + sway) * t * 1.2);
  vec3 wide = normalize(cross(along, normalize(cameraPosition - p)));
  p += wide * side * (0.15 + 0.13 * aSeed.z) * (1.0 - pow(t, 2.2)) * smoothstep(-0.12, 0.12, t);
  vW = p; vT = t; vSeed = aSeed.w;
  vN = normalize(cross(wide, along) + wide * side * 0.7);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const HAIR_FRAG = /* glsl */ `
${SKIN_LIGHT_GLSL}
varying vec3 vW, vN; varying float vT, vSeed;
void main() {
  if (uClip > 0.5 && vW.y < -0.2) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  vec3 al = mix(vec3(0.022, 0.026, 0.024), vec3(0.20, 0.075, 0.030), smoothstep(0.15, 0.95, vT)) * (0.65 + 0.7 * vSeed);
  vec3 c = lightSkin(al, n, n, vW, 0.38, 0.45 + 0.55 * vT, 0.45);
  c += uSunTint * vec3(1.9, 0.55, 0.14) * pow(max(dot(-v, uSunDir), 0.0), 3.0) * vT * 0.55;
  c += vec3(3.6, 0.55, 0.05) * smoothstep(0.80, 1.0, vT) * uHeat * 0.35 * vSeed;
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

const WHISKER_VERT = /* glsl */ `
attribute vec2 aUv;
varying vec3 vW, vN; varying float vT, vSeed;
void main() {
  vW = position; vT = aUv.x; vSeed = 0.45; vN = normalize(normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

/** Sungut lentur: rantai titik (verlet) yang benar-benar tertinggal saat kepala berayun. */
class Whisker {
  readonly mesh: Mesh;
  private readonly geo = new InstancedBufferGeometry();
  private readonly pts: Vector3[] = Array.from({ length: LINKS }, () => new Vector3());
  private readonly old: Vector3[] = Array.from({ length: LINKS }, () => new Vector3());
  private readonly pos: BufferAttribute;
  private readonly nor: BufferAttribute;
  private readonly d = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private started = false;

  constructor(mat: ShaderMaterial, private readonly link: number, private readonly thick: number, private readonly seed: number) {
    const ring = 5;
    this.pos = new BufferAttribute(new Float32Array(LINKS * ring * 3), 3);
    this.nor = new BufferAttribute(new Float32Array(LINKS * ring * 3), 3);
    const uv = new Float32Array(LINKS * ring * 2);
    const idx: number[] = [];
    for (let i = 0; i < LINKS; i++) {
      for (let j = 0; j < ring; j++) {
        uv[(i * ring + j) * 2] = i / (LINKS - 1);
        if (i < LINKS - 1) {
          const k = (j + 1) % ring;
          idx.push(i * ring + j, (i + 1) * ring + j, i * ring + k, i * ring + k, (i + 1) * ring + j, (i + 1) * ring + k);
        }
      }
    }
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('normal', this.nor);
    this.geo.setAttribute('aUv', new BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.geo.instanceCount = 1;
    this.mesh = new Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  update(root: Vector3, aim: Vector3, dt: number, time: number): void {
    const { pts, old } = this;
    if (!this.started || pts[0]!.distanceToSquared(root) > 400) {
      this.started = true;
      for (let i = 0; i < LINKS; i++) old[i]!.copy(pts[i]!.copy(root).addScaledVector(aim, i * this.link));
    }
    const step = Math.min(dt, 1 / 30);
    if (step > 1e-4) {
      for (let i = 1; i < LINKS; i++) {
        const p = pts[i]!;
        this.d.subVectors(p, old[i]!).multiplyScalar(0.955);
        old[i]!.copy(p);
        const t = i / LINKS;
        p.add(this.d);
        p.y -= 17 * step * step;
        p.x += Math.sin(time * 1.7 + this.seed + t * 5) * 7 * step * step;
        p.z += Math.cos(time * 1.3 + this.seed + t * 4) * 7 * step * step;
        // Pangkal kaku mengikuti arah tumbuhnya.
        this.a.copy(root).addScaledVector(aim, i * this.link);
        p.lerp(this.a, (1 - t) ** 4 * 0.24);
      }
      for (let k = 0; k < 4; k++) {
        pts[0]!.copy(root);
        for (let i = 1; i < LINKS; i++) {
          this.d.subVectors(pts[i]!, pts[i - 1]!);
          const len = Math.max(1e-4, this.d.length());
          pts[i]!.addScaledVector(this.d, (this.link - len) / len);
        }
      }
    }
    for (let i = 0; i < LINKS; i++) {
      this.d.subVectors(pts[Math.min(LINKS - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
      this.a.set(0, 1, 0).cross(this.d);
      if (this.a.lengthSq() < 1e-4) this.a.set(1, 0, 0);
      this.a.normalize();
      this.b.crossVectors(this.d, this.a);
      const r = this.thick * (1 - (i / (LINKS - 1)) * 0.92);
      for (let j = 0; j < 5; j++) {
        const g = (j / 5) * Math.PI * 2;
        const x = this.a.x * Math.cos(g) + this.b.x * Math.sin(g);
        const y = this.a.y * Math.cos(g) + this.b.y * Math.sin(g);
        const z = this.a.z * Math.cos(g) + this.b.z * Math.sin(g);
        const p = pts[i]!;
        this.pos.setXYZ(i * 5 + j, p.x + x * r, p.y + y * r, p.z + z * r);
        this.nor.setXYZ(i * 5 + j, x, y, z);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
  }
}

type Uniforms = Record<string, { value: unknown }>;

/** Surai dan sungut naga: gerak ikutan yang membuat kepala terasa berbobot. */
export class DragonHair {
  private readonly geo = new InstancedBufferGeometry();
  private readonly mane: Mesh;
  private readonly maneMat: ShaderMaterial;
  private readonly whiskerMat: ShaderMaterial;
  private readonly whiskers: Whisker[];
  private readonly drag = new Vector3();
  private readonly lastHead = new Vector3();
  private readonly right = new Vector3();
  private readonly root = new Vector3();
  private readonly aim = new Vector3();

  constructor(private readonly scene: Scene, shared: SharedUniforms, skin: Uniforms) {
    const strip = new PlaneGeometry(1, 1, 2, 9);
    this.geo.index = strip.index;
    this.geo.setAttribute('position', strip.attributes.position!);
    this.geo.setAttribute('uv', strip.attributes.uv!);
    const rng = createRng(83);
    this.geo.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: HAIRS * 4 }, () => rng()), 4));
    this.geo.instanceCount = HAIRS;
    this.maneMat = new ShaderMaterial({ side: DoubleSide, uniforms: { ...shared, ...skin, uDrag: { value: this.drag } }, vertexShader: MANE_VERT, fragmentShader: HAIR_FRAG });
    this.whiskerMat = new ShaderMaterial({ side: DoubleSide, uniforms: { ...shared, ...skin }, vertexShader: WHISKER_VERT, fragmentShader: HAIR_FRAG });
    this.mane = new Mesh(this.geo, this.maneMat);
    this.mane.frustumCulled = false;
    this.whiskers = [new Whisker(this.whiskerMat, 0.92, 0.20, 0), new Whisker(this.whiskerMat, 0.92, 0.20, 2.4), new Whisker(this.whiskerMat, 0.46, 0.13, 4.1), new Whisker(this.whiskerMat, 0.46, 0.13, 5.5)];
    scene.add(this.mane, ...this.whiskers.map((w) => w.mesh));
  }

  update(head: Vector3, look: Vector3, time: number, dt: number): void {
    if (dt > 1e-4) {
      this.root.subVectors(this.lastHead, head).divideScalar(dt * 26);
      if (this.root.lengthSq() > 2.2) this.root.setLength(1.48);
      this.drag.lerp(this.root, 1 - Math.exp(-3.2 * dt));
    }
    this.lastHead.copy(head);
    this.right.set(-look.z, 0, look.x).normalize();
    this.whiskers.forEach((w, i) => {
      const s = i % 2 === 0 ? -1 : 1;
      const chin = i > 1;
      this.root.copy(head).addScaledVector(look, chin ? 6.4 : 8.0).addScaledVector(this.right, s * (chin ? 0.7 : 1.0));
      this.root.y += chin ? -2.2 : 0.05;
      this.aim.copy(this.right).multiplyScalar(s * (chin ? 0.35 : 1.0)).addScaledVector(look, chin ? -0.3 : 0.15);
      this.aim.y += chin ? -0.9 : 0.12;
      w.update(this.root, this.aim.normalize(), dt, time);
    });
  }

  dispose(): void {
    this.scene.remove(this.mane, ...this.whiskers.map((w) => w.mesh));
    this.geo.dispose();
    this.maneMat.dispose();
    this.whiskerMat.dispose();
    for (const w of this.whiskers) w.dispose();
  }
}
