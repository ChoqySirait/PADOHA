import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Euler, Mesh, Quaternion, Scene, ShaderMaterial, Vector3,
} from 'three';
import { Session } from '../game/session';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { meshFromSdf, smin } from './surface-nets';

const TRAIL = 90;

const VERT = /* glsl */ `
attribute vec3 aWing; // x = jarak dari pundak, y = posisi tali busur, z = bagian: 0 badan, 1 sayap, 2 ekor
uniform float uFlap, uFold, uTime;
varying vec3 vW, vL, vWing;
varying vec3 vN;
void main() {
  vec3 p = position;
  if (aWing.z > 0.5 && aWing.z < 1.5) {
    float s = aWing.x, side = sign(p.x);
    float inner = uFlap * 0.55, outer = uFlap * 0.62 - 0.12;
    float lift = sin(inner) * min(s, 0.4) + sin(inner + outer) * max(s - 0.4, 0.0);
    p.y += lift * 3.1;
    p.x *= mix(1.0, 0.42, uFold) * (1.0 - abs(uFlap) * 0.10 * s);
    p.z += uFold * s * s * 1.9 + abs(uFlap) * s * 0.12;
  } else if (aWing.z > 1.5) {
    p.x *= mix(1.0, 0.45, uFold);
    p.y += sin(uTime * 7.0 + aWing.x * 3.0) * 0.05 * aWing.x;
  }
  vL = position; vWing = aWing;
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform float uGuard, uHurt, uTime;
varying vec3 vW, vL, vWing, vN;
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = vWing.z < 0.5 ? normalize(vN) : normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(n, v) < 0.0) n = -n;
  vec3 steel = mix(vec3(0.018, 0.035, 0.085), vec3(0.05, 0.12, 0.22), pow(1.0 - max(dot(n, v), 0.0), 2.0));
  vec3 al; float feather = 1.0;
  if (vWing.z < 0.5) {
    float under = smoothstep(0.03, -0.10, vL.y);
    al = mix(steel, vec3(0.40, 0.31, 0.21), under * smoothstep(-0.65, -0.35, vL.z));
    al = mix(al, vec3(0.42, 0.10, 0.035), smoothstep(-0.52, -0.66, vL.z) * smoothstep(-0.98, -0.86, vL.z) * smoothstep(0.10, 0.0, vL.y));
    al = mix(al, vec3(0.012), smoothstep(-0.93, -0.98, vL.z));
    vec2 eye = vec2(vL.z + 0.80, vL.y - 0.055); if (length(eye) < 0.032 && abs(vL.x) > 0.06) al = vec3(0.003);
    al *= 0.8 + 0.35 * noise(vL.xz * 26.0 + vL.y * 14.0);
  } else {
    // Bulu terbang: garis tulang bulu dan tepi belakang bergerigi.
    float q = vWing.z < 1.5 ? vWing.x * 17.0 + vWing.y * 2.2 : vWing.y * 5.0;
    float f = fract(q);
    float edge = vWing.z < 1.5 ? 1.0 - 0.13 * abs(f - 0.5) * 2.0 : 1.0;
    if (vWing.z < 1.5 && vWing.y > edge) discard;
    feather = smoothstep(0.0, 0.12, f) * (0.72 + 0.28 * f);
    al = mix(steel, vec3(0.05, 0.042, 0.045), smoothstep(0.35, 0.8, vWing.y)) * (0.65 + 0.5 * feather);
    if (vL.y > vW.y) al *= 1.0;
  }
  vec3 sun = uSunTint * vec3(5.0, 2.4, 1.1);
  float nl = max(dot(n, uSunDir), 0.0);
  vec3 c = al * (uAmbTint * mix(vec3(0.18, 0.13, 0.12), vec3(0.45, 0.55, 0.8), 0.5 + 0.5 * n.y) + sun * nl);
  c += sun * pow(max(dot(n, normalize(v + uSunDir)), 0.0), 38.0) * 0.10;
  // Cahaya matahari menembus bulu tipis
  if (vWing.z > 0.5) c += vec3(1.5, 0.55, 0.16) * pow(max(dot(-v, uSunDir), 0.0), 3.0) * 0.30 * feather;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.2);
  vec3 gold = vec3(2.6, 1.30, 0.38);
  float tip = vWing.z < 0.5 ? 0.0 : smoothstep(0.45, 1.0, vWing.x) * 0.55 + smoothstep(0.88, 0.0, vWing.y) * smoothstep(0.10, 0.0, vWing.y) * 0.8;
  c += gold * (rim * 0.10 + tip * (0.40 + 0.35 * feather)) + gold * uGuard * (0.6 + rim * 2.2);
  c = mix(c, vec3(3.0, 0.35, 0.08), uHurt * 0.7);
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

function bodySdf(x: number, y: number, z: number): number {
  const r = Math.hypot(x, y * 1.08);
  const t = Math.max(0, Math.min(1, (z + 0.62) / 1.25));
  const prof = 0.235 * Math.pow(Math.sin(Math.PI * (0.16 + t * 0.8)), 0.8);
  let d = Math.max(r - prof, Math.abs(z - 0.005) - 0.66);
  d = smin(d, Math.hypot(x, (y - 0.02) * 1.1, z + 0.76) - 0.165, 0.16);
  const b = Math.max(0, Math.min(1, (-z - 0.84) / 0.24));
  d = smin(d, Math.max(Math.hypot(x, y + 0.005) - 0.075 * (1 - b), Math.abs(z + 0.97) - 0.13), 0.06);
  return d;
}

function buildBird(): BufferGeometry {
  const body = meshFromSdf(bodySdf, [-0.4, -0.4, -1.2], [0.4, 0.4, 0.8], 0.035);
  const pos: number[] = Array.from(body.attributes.position!.array);
  const nor: number[] = Array.from(body.attributes.normal!.array);
  const wing: number[] = new Array<number>(pos.length).fill(0);
  const index: number[] = Array.from(body.index!.array);
  body.dispose();

  const sheet = (nu: number, nv: number, part: number, fn: (u: number, v: number) => [number, number, number]): void => {
    const base = pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const u = i / nu;
        const v = j / nv;
        pos.push(...fn(u, v));
        nor.push(0, 1, 0);
        wing.push(u, v, part);
      }
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = base + i * (nv + 1) + j;
        index.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
      }
    }
  };
  for (const s of [-1, 1]) {
    // Sayap sabit: tepi depan melengkung, ujung runcing menyapu ke belakang.
    sheet(30, 7, 1, (u, v) => {
      const lead = -0.42 - Math.sin(Math.min(1, u * 1.9) * Math.PI * 0.5) * 0.36 + Math.pow(u, 2.1) * 1.72;
      const chord = (1.12 * Math.pow(1 - u, 0.55) + 0.07) * (1 - 0.08 * Math.sin(u * Math.PI));
      const camber = Math.sin(v * Math.PI) * 0.055 * (1 - u) + 0.08;
      return [s * (0.13 + u * 2.7), camber + Math.sin(u * Math.PI) * 0.2 - v * chord * 0.42, lead + v * chord];
    });
    // Ekor bercabang panjang.
    sheet(16, 3, 2, (u, v) => {
      const w = 0.34 * Math.pow(1 - u, 0.7) + 0.02;
      return [s * (0.02 + Math.pow(u, 1.25) * 0.72 + (v - 0.35) * w), 0.02 - u * 0.22, 0.52 + u * 1.95];
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aWing', new BufferAttribute(new Float32Array(wing), 3));
  g.setIndex(index);
  return g;
}

/** Burung layang-layang dan pita cahaya yang mengikuti jejak terbang sebenarnya. */
export class SwallowAndRibbon {
  readonly uBird = { value: new Vector3() };
  readonly trailMesh: Mesh;
  private readonly geo = buildBird();
  private readonly mat: ShaderMaterial;
  private readonly mesh: Mesh;
  private readonly trailGeo = new BufferGeometry();
  private readonly trailMat: ShaderMaterial;
  private readonly trail = new Float32Array(TRAIL * 6);
  private readonly path: Vector3[] = Array.from({ length: TRAIL }, () => new Vector3());
  private readonly side = new Vector3();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly quat = new Quaternion();
  private flapPhase = 0;
  private flapPower = 1;
  private hurt = 0;
  private sinceTrail = 0;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    this.mat = new ShaderMaterial({
      uniforms: { ...shared, uFlap: { value: 0 }, uFold: { value: 0 }, uGuard: { value: 0 }, uHurt: { value: 0 } },
      side: DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
    });
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.scale.setScalar(1.15);

    const t = new Float32Array(TRAIL * 2);
    const idx: number[] = [];
    for (let i = 0; i < TRAIL; i++) {
      t[i * 2] = t[i * 2 + 1] = i / (TRAIL - 1);
      if (i < TRAIL - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.trailGeo.setAttribute('position', new BufferAttribute(this.trail, 3));
    this.trailGeo.setAttribute('t', new BufferAttribute(t, 1));
    this.trailGeo.setIndex(idx);
    this.trailMat = new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPower: { value: 0 } },
      vertexShader: 'attribute float t; varying float vT; void main(){ vT = t; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uPower; varying float vT;
        void main(){ float a = pow(1.0 - vT, 1.6) * smoothstep(0.0, 0.05, vT); gl_FragColor = vec4(mix(vec3(2.2, 0.95, 0.20), vec3(1.0, 0.18, 0.02), vT) * uPower, a); }`,
    });
    this.trailMesh = new Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    scene.add(this.mesh, this.trailMesh);
  }

  setVisible(v: boolean): void {
    this.mesh.visible = this.trailMesh.visible = v;
  }

  flashHurt(): void {
    this.hurt = 1;
  }

  resetTrail(p: Vector3): void {
    for (const q of this.path) q.copy(p);
  }

  /** Mengembalikan true saat kepakan turun dimulai, untuk bunyi sayap. */
  update(s: Session, dt: number, position: Vector3): boolean {
    const f = s.flight;
    this.uBird.value.copy(position);
    this.mesh.position.copy(position);
    this.euler.set(f.pitch, -f.yaw, -f.roll);
    this.quat.setFromEuler(this.euler);
    this.mesh.quaternion.slerp(this.quat, 1 - Math.exp(-22 * dt));

    const effort = f.dashing ? 0 : f.boosting ? 1 : f.pitch > 0.12 ? 0.85 : f.pitch < -0.15 ? 0.06 : 0.42;
    this.flapPower += (effort - this.flapPower) * (1 - Math.exp(-5 * dt));
    const before = this.flapPhase;
    this.flapPhase += dt * (7 + this.flapPower * 13);
    const u = this.mat.uniforms;
    u.uFlap!.value = Math.sin(this.flapPhase) * (0.1 + this.flapPower * 0.95) + 0.12;
    u.uFold!.value += ((f.dashing ? 1 : f.pitch < -0.5 ? 0.55 : 0) - u.uFold!.value) * (1 - Math.exp(-12 * dt));
    u.uGuard!.value += ((f.guarding ? 1.6 : 0) - u.uGuard!.value) * (1 - Math.exp(-18 * dt));
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    u.uHurt!.value = this.hurt * (0.5 + 0.5 * Math.sin(s.time * 40));

    // Pita: jejak nyata, lebih terang saat boost dan melilit.
    this.sinceTrail += dt;
    if (this.sinceTrail > 1 / 50) {
      this.sinceTrail = 0;
      const last = this.path.pop()!;
      this.path.unshift(last.copy(position).addScaledVector(f.forward, -0.9));
    }
    const winding = s.active ? s.active.progress : 0;
    const blaze = s.skills.blazeActive;
    const power = (f.orbiting ? 1.25 + winding : f.boosting || f.dashing ? 0.8 : 0.35) + (blaze ? 1.1 : 0);
    this.trailMat.uniforms.uPower!.value += (power - this.trailMat.uniforms.uPower!.value) * (1 - Math.exp(-6 * dt));
    for (let i = 0; i < TRAIL; i++) {
      const a = this.path[i]!;
      const b = this.path[Math.min(TRAIL - 1, i + 1)]!;
      this.side.subVectors(b, a).cross(s.active && f.orbiting ? s.active.axis : UP);
      if (this.side.lengthSq() < 1e-6) this.side.set(1, 0, 0);
      const w = (f.orbiting ? 0.17 : 0.055) * (blaze ? 1.85 : 1) * (1 - (i / TRAIL) * 0.6);
      this.side.normalize().multiplyScalar(w);
      const o = i * 6;
      this.trail[o] = a.x - this.side.x;
      this.trail[o + 1] = a.y - this.side.y;
      this.trail[o + 2] = a.z - this.side.z;
      this.trail[o + 3] = a.x + this.side.x;
      this.trail[o + 4] = a.y + this.side.y;
      this.trail[o + 5] = a.z + this.side.z;
    }
    this.trailGeo.attributes.position!.needsUpdate = true;
    return this.flapPower > 0.3 && Math.floor(before / (Math.PI * 2)) !== Math.floor(this.flapPhase / (Math.PI * 2));
  }

  dispose(): void {
    this.scene.remove(this.mesh, this.trailMesh);
    this.geo.dispose();
    this.mat.dispose();
    this.trailGeo.dispose();
    this.trailMat.dispose();
  }
}

const UP = new Vector3(0, 1, 0);
