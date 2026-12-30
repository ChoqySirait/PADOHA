import {
  BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Scene, ShaderMaterial, Vector3,
} from 'three';
import { BOATS, ISLAND } from '../config/world';
import { createRng } from '../core/rng';
import { boatPosition } from '../game/boats';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { calderaHeight } from './caldera';
import { islandHeight } from './land';
import { meshFromSdf, smin } from './surface-nets';

const VERT = /* glsl */ `
attribute vec4 aTint;
uniform float uTime;
varying vec3 vW, vN, vL; varying vec4 vTint;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec3 p = position;
#ifdef SWAY
  p.xz += vec2(sin(uTime * 1.1 + aTint.x * 30.0), cos(uTime * 0.9 + aTint.y * 30.0)) * 0.035 * max(p.y, 0.0) * max(p.y, 0.0);
#endif
  vL = position; vTint = aTint;
  vW = (m * vec4(p, 1.0)).xyz;
  vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const LIGHT = /* glsl */ `
${ATMOSPHERE_GLSL}
varying vec3 vW, vN, vL; varying vec4 vTint;
uniform float uTime;
vec3 shade(vec3 al, vec3 n, float ao) {
  return al * (uAmbTint * mix(vec3(0.14, 0.12, 0.12), vec3(0.33, 0.41, 0.60), 0.5 + 0.5 * n.y) * ao + uSunTint * vec3(4.7, 2.1, 0.92) * max(dot(n, uSunDir), 0.0) * ao
    + vec3(1.0, 1.1, 1.5) * uFlash + vec3(3.0, 0.55, 0.08) * uMagma * (0.55 - 0.35 * n.y) * exp(-max(vW.y, 0.0) * 0.03));
}`;

const TREE_FRAG = /* glsl */ `
${LIGHT}
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 n = normalize(vN);
  float leaf = noise(vW.xz * 2.3 + vW.y * 1.7) * 0.40 + noise(vW.xy * 7.3 + vW.z * 5.1) * 0.60;
  n = normalize(n + (vec3(leaf, noise(vW.yz * 6.9 + 3.0), noise(vW.zx * 7.7)) - 0.5) * 2.0);
  float trunk = smoothstep(0.30, 0.20, vL.y);
  // Tepi tajuk berlubang-lubang seperti daun, bukan gumpalan mulus.
  float rim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)));
  float gapN = noise(vW.xy * 5.6 + vW.z * 4.1) * 0.5 + noise(vW.zy * 9.3 - vW.x * 5.1) * 0.5;
  if (trunk < 0.5 && gapN < 0.27 + 0.42 * rim * rim) discard;
  if (dot(n, cameraPosition - vW) < 0.0) n = -n;
  vec3 al = mix(vec3(0.014, 0.030, 0.012), vec3(0.070, 0.092, 0.028), leaf) * (0.65 + 0.7 * vTint.z);
  al = mix(al, vec3(0.10, 0.075, 0.03), vTint.w * 0.35);
  al = mix(al, vec3(0.045, 0.032, 0.024), trunk);
  float ao = mix(0.20, 1.0, smoothstep(0.15, 1.5, vL.y)) * (0.55 + 0.6 * leaf);
  vec3 v = normalize(cameraPosition - vW);
  vec3 c = shade(al, n, ao) + uSunTint * vec3(0.9, 0.55, 0.16) * al * 3.0 * pow(max(dot(-v, uSunDir), 0.0), 3.0) * leaf * (1.0 - trunk);
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

const HOUSE_FRAG = /* glsl */ `
${LIGHT}
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(n, cameraPosition - vW) < 0.0) n = -n;
  float roof = smoothstep(1.52, 1.56, vL.y);
  float thatch = noise(vec2(vL.z * 26.0, vL.y * 5.0 + vL.x * 5.0));
  vec3 al = mix(vec3(0.085, 0.045, 0.026) * (0.7 + 0.6 * noise(vec2(vL.y * 14.0, vL.z * 3.0))), vec3(0.075, 0.062, 0.046) * (0.6 + 0.7 * thatch), roof);
  al = mix(al, vec3(0.16, 0.030, 0.016), step(0.86, fract(vL.y * 2.1)) * (1.0 - roof) * step(0.7, vL.y) * 0.8);
  vec3 c = shade(al, n, mix(0.75, 1.0, roof));
  // Jendela berlampu minyak yang berkedip pelan.
  float win = step(abs(fract(vL.z * 1.1 + 0.25) - 0.5), 0.15) * step(abs(vL.y - 1.12), 0.15) * step(0.55, abs(vL.x)) * (1.0 - roof);
  float door = step(abs(vL.x), 0.20) * step(abs(vL.y - 1.05), 0.28) * step(1.2, abs(vL.z)) * (1.0 - roof);
  float lit = step(vTint.x, 0.78) * (0.82 + 0.18 * sin(uTime * (5.0 + vTint.y * 4.0) + vTint.z * 20.0));
  c += vec3(5.2, 2.1, 0.55) * max(win, door) * lit;
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition) + vec3(1.7, 0.62, 0.13) * max(win, door) * lit, 1.0);
}`;

const BOAT_FRAG = /* glsl */ `
${LIGHT}
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 n = normalize(vN);
  float lamp = smoothstep(0.17, 0.12, distance(vL, vec3(0.0, 0.95, -1.55)));
  float band = step(0.30, vL.y) * step(vL.y, 0.40);
  vec3 al = mix(vec3(0.060, 0.038, 0.024) * (0.7 + 0.6 * noise(vL.zy * vec2(3.0, 16.0))), vec3(0.22, 0.045, 0.02), band * 0.8);
  float glow = vTint.w;
  vec3 c = shade(al, n, 0.9) + al * vec3(10.0, 4.4, 1.2) * glow / (0.3 + dot(vL - vec3(0.0, 0.95, -1.55), vL - vec3(0.0, 0.95, -1.55)) * 1.4);
  c = applyFog(c, vW, cameraPosition) + vec3(9.0, 4.0, 1.1) * lamp * glow * (0.9 + 0.1 * sin(uTime * 7.0 + vTint.x * 9.0));
  gl_FragColor = vec4(c, 1.0);
}`;

/** Rumpun pohon: tiga batang dan banyak gumpalan tajuk bertingkat dengan sela di antaranya. */
const CANOPY: readonly (readonly [number, number, number, number])[] = (() => {
  const rng = createRng(19);
  const out: [number, number, number, number][] = [];
  for (const [cx, cz, top] of [[0, 0, 2.05], [0.95, 0.35, 1.55], [-0.75, 0.55, 1.7], [0.15, -0.9, 1.35]] as const) {
    for (let i = 0; i < 11; i++) {
      const h = rng();
      const a = rng() * Math.PI * 2;
      const o = (0.22 + rng() * 0.46) * (1.2 - h * 0.85);
      out.push([cx + Math.cos(a) * o, top * (0.20 + h * 0.62), cz + Math.sin(a) * o, 0.20 + rng() * 0.16]);
    }
  }
  return out;
})();
const TRUNKS = [[0, 0, 1.6], [0.95, 0.35, 1.2], [-0.75, 0.55, 1.3], [0.15, -0.9, 1.0]] as const;

function treeSdf(x: number, y: number, z: number): number {
  let c = 1e9;
  for (const [a, b, e, r] of CANOPY) c = Math.min(c, Math.hypot(x - a, (y - b) * 1.5, z - e) - r);
  c += Math.sin(x * 13 + y * 9) * Math.sin(z * 14 - y * 8) * 0.055 + Math.sin(x * 27 - z * 21) * Math.sin(y * 25 + z * 9) * 0.03;
  for (const [a, e, h] of TRUNKS) c = Math.min(c, Math.max(Math.hypot(x - a - y * 0.06, z - e) - 0.07, y - h, -y - 0.4));
  return c;
}

/** Perahu kayu ramping dengan lentera di haluan. */
function boatSdf(x: number, y: number, z: number): number {
  const k = Math.min(1, Math.abs(z) / 2.3);
  const keel = 0.55 * k * k * k;
  const half = 0.40 * (1 - k * k * k);
  let d = Math.max(Math.hypot(x, (y - 0.42 - keel) * 1.05) - half - 0.05, y - 0.42 - keel, Math.abs(z) - 2.3);
  d = Math.max(d, -(Math.max(Math.hypot(x, (y - 0.46 - keel) * 1.05) - half + 0.03)));
  d = Math.min(d, Math.max(Math.hypot(x, z + 1.55) - 0.045, Math.abs(y - 0.5) - 0.42), Math.hypot(x, y - 0.95, z + 1.55) - 0.12);
  // Pendayung duduk, hanya siluet.
  return smin(d, Math.min(Math.hypot(x, (y - 0.62) * 0.7, z - 0.9) - 0.20, Math.hypot(x, y - 1.05, z - 0.88) - 0.12), 0.06);
}

/** Rumah panggung dengan atap pelana melengkung. */
function houseGeometry(): BufferGeometry {
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  };
  box(-0.62, 0.62, 0.68, 1.55, -1.25, 1.25);
  for (const x of [-0.5, 0.5]) for (const z of [-1.1, -0.35, 0.35, 1.1]) box(x - 0.06, x + 0.06, -0.8, 0.7, z - 0.06, z + 0.06);
  const n = 12;
  const at = (i: number): { z: number; ridge: number; eave: number; w: number } => {
    const u = (i / n) * 2 - 1;
    return { z: u * 2.05, ridge: 2.55 + u * u * 0.85, eave: 1.56 + u * u * 0.32, w: 0.98 - u * u * 0.22 };
  };
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at(i + 1);
    for (const s of [-1, 1]) quad([s * a.w, a.eave, a.z], [s * b.w, b.eave, b.z], [0, b.ridge, b.z], [0, a.ridge, a.z]);
  }
  for (const i of [1, n - 1]) {
    const a = at(i);
    pos.push(-a.w * 0.9, a.eave, a.z * 0.93, a.w * 0.9, a.eave, a.z * 0.93, 0, a.ridge - 0.1, a.z * 0.93);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

const BOAT_SIZE = 1.75;

interface Spot { x: number; y: number; z: number; yaw: number; size: number }

/** Kehidupan di tepi danau: hutan pantai, tiga kampung berlampu, perahu, dan pepohonan pulau. */
export class ShoreLife {
  private readonly treeGeo = meshFromSdf(treeSdf, [-1.6, -0.45, -1.7], [1.8, 2.5, 1.4], 0.29);
  private readonly groveGeo = meshFromSdf(treeSdf, [-1.6, -0.45, -1.7], [1.8, 2.5, 1.4], 0.17);
  private readonly houseGeo = houseGeometry();
  private readonly boatGeo = meshFromSdf(boatSdf, [-0.6, -0.1, -2.5], [0.6, 1.4, 2.5], 0.07);
  private readonly mats: ShaderMaterial[] = [];
  private readonly trees: InstancedMesh;
  private readonly grove: InstancedMesh;
  private readonly houses: InstancedMesh;
  private readonly boats: InstancedMesh;
  private readonly treeTotal: number;
  private readonly groveTotal: number;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);

  constructor(private readonly scene: Scene, private readonly shared: SharedUniforms) {
    const rng = createRng(733);
    const shore: Spot[] = [];
    const village: Spot[] = [];
    const centers = [-1.95, -0.92, 2.62];
    for (let i = 0; i < 9000 && (shore.length < 620 || village.length < 33); i++) {
      const c = centers[i % 3]!;
      const isHouse = village.length < 33 && i % 4 === 0;
      const a = isHouse ? c + (rng() - 0.5) * 0.19 : rng() * Math.PI * 2;
      const r = 300 + rng() * 260;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = calderaHeight(x, z);
      const slope = Math.hypot(calderaHeight(x + 4, z) - y, calderaHeight(x, z + 4) - y) / 4;
      if (isHouse) {
        if (y < 3.2 || y > 19 || slope > 0.42 || village.some((h) => Math.hypot(h.x - x, h.z - z) < 15)) continue;
        village.push({ x, y: y + 0.4, z, yaw: -a + Math.PI / 2 + (rng() - 0.5) * 0.5, size: 4.0 + rng() * 1.3 });
      } else if (shore.length < 620) {
        if (y < 2.2 || y > 52 || slope > 0.85 || rng() < y / 70 || village.some((h) => Math.hypot(h.x - x, h.z - z) < 9)) continue;
        shore.push({ x, y: y - 0.6, z, yaw: rng() * 6.28, size: 3.4 + rng() * 4.2 });
      }
    }
    const isle: Spot[] = [];
    for (let i = 0; i < 4000 && isle.length < 230; i++) {
      const x = (rng() - 0.5) * ISLAND.radius * 1.8;
      const z = (rng() - 0.5) * ISLAND.radius * 1.6;
      const y = islandHeight(x, z);
      if (y > 5.5 && Math.sin(x * 0.09) + Math.sin(z * 0.11 + 1) > -0.7) isle.push({ x: ISLAND.x + x, y: y - 0.7, z: ISLAND.z + z, yaw: rng() * 6.28, size: 1.7 + rng() * 1.9 });
    }
    const fleet = BOATS.map(([x, z, yaw]) => ({ x, y: 0, z, yaw, size: BOAT_SIZE }));

    const tree = this.material(TREE_FRAG, { SWAY: 1 });
    this.trees = this.place(this.treeGeo, tree, shore, rng);
    this.grove = this.place(this.groveGeo, tree, isle, rng);
    this.houses = this.place(this.houseGeo, this.material(HOUSE_FRAG), village, rng);
    this.boats = this.place(this.boatGeo, this.material(BOAT_FRAG), fleet, rng);
    for (let i = 0; i < BOATS.length; i++) this.setLantern(i, 1);
    this.grove.visible = false;
    this.treeTotal = shore.length;
    this.groveTotal = isle.length;
  }

  /** Lentera perahu: 0 padam, 1 menyala. */
  setLantern(i: number, lit: number): void {
    const tint = this.boats.geometry.attributes.aTint as InstancedBufferAttribute;
    if (tint.getW(i) === lit) return;
    tint.setW(i, lit);
    tint.needsUpdate = true;
  }

  /** Kerapatan hutan 0,35..1 menurut preset grafis. */
  setBudget(v: number): void {
    this.trees.count = Math.round(this.treeTotal * v);
    this.grove.count = Math.round(this.groveTotal * Math.max(0.6, v));
  }

  /** Pepohonan pulau ikut bangkit; tajuknya terbuka setelah muncul dari air. */
  setIsland(rise: number, level: number): void {
    this.grove.visible = rise > 0.35;
    this.grove.position.y = level;
  }

  update(time: number, storm: number): void {
    // Perahu berlindung saat badai dan kembali saat danau tenang.
    const calm = Math.max(0, Math.min(1, (1.55 - storm) * 2.5)) * (1 - Math.min(1, this.shared.uMagma.value * 4));
    this.boats.visible = calm > 0.01;
    if (!this.boats.visible) return;
    BOATS.forEach(([, , yaw], i) => {
      const roll = Math.sin(time * 0.9 + i) * 0.07 * storm;
      this.q.setFromAxisAngle(this.axis, yaw + roll * 0.6);
      boatPosition(i, time, storm, this.p).y -= 0.30 + (1 - calm) * 4;
      this.m.compose(this.p, this.q, this.s.setScalar(BOAT_SIZE));
      this.boats.setMatrixAt(i, this.m);
    });
    this.boats.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    const all = [this.trees, this.grove, this.houses, this.boats];
    this.scene.remove(...all);
    for (const m of all) {
      m.geometry.dispose();
      m.dispose();
    }
    for (const m of this.mats) m.dispose();
    this.treeGeo.dispose();
    this.groveGeo.dispose();
    this.houseGeo.dispose();
    this.boatGeo.dispose();
  }

  private material(fragmentShader: string, defines: Record<string, number> = {}): ShaderMaterial {
    const m = new ShaderMaterial({ side: DoubleSide, defines: { FBM_OCTAVES: 3, ...defines }, uniforms: { ...this.shared }, vertexShader: VERT, fragmentShader });
    this.mats.push(m);
    return m;
  }

  private place(source: BufferGeometry, mat: ShaderMaterial, spots: readonly Spot[], rng: () => number): InstancedMesh {
    const geo = source.clone();
    const tint = new Float32Array(spots.length * 4);
    for (let i = 0; i < tint.length; i++) tint[i] = rng();
    geo.setAttribute('aTint', new InstancedBufferAttribute(tint, 4));
    const mesh = new InstancedMesh(geo, mat, spots.length);
    mesh.frustumCulled = false;
    spots.forEach((o, i) => {
      this.m.compose(this.p.set(o.x, o.y, o.z), this.q.setFromAxisAngle(this.axis, o.yaw), this.s.setScalar(o.size));
      mesh.setMatrixAt(i, this.m);
    });
    this.scene.add(mesh);
    return mesh;
  }
}
