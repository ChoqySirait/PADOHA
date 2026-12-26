import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  InstancedMesh,
  Matrix4,
  Mesh,
  NearestFilter,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { DragonDetailConfig } from '../config/graphics';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { buildDragonHead } from './dragon-head';

export const SPINE_SEGMENTS = 128;
export const SPINE_SPACING = 1.55;
export const BIND_SEGMENT = 58;

export const SPINE_GLSL = /* glsl */ `
uniform sampler2D uSpine;
const float SN = ${SPINE_SEGMENTS}.0;
vec4 sp(float u, float row) {
  float x = clamp(u, 0.0, 1.0) * (SN - 1.0);
  float i = floor(x);
  vec4 a = texelFetch(uSpine, ivec2(int(i), int(row)), 0);
  vec4 b = texelFetch(uSpine, ivec2(int(min(i + 1.0, SN - 1.0)), int(row)), 0);
  return mix(a, b, x - i);
}
void frame(float u, out vec3 c, out vec3 t, out vec3 n, out vec3 b, out float r) {
  vec4 p = sp(u, 0.0);
  c = p.xyz;
  r = p.w;
  t = normalize(sp(u + 0.008, 0.0).xyz - sp(u - 0.008, 0.0).xyz);
  n = sp(u, 1.0).xyz;
  n = normalize(n - t * dot(n, t));
  b = cross(t, n);
}`;

const NAGA_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform float uTime;
uniform vec3 uBird;
varying vec3 vW, vN;
varying vec2 vUv2;
varying float vSpike;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  vec2 q = vec2(vUv2.x * 150.0, vUv2.y * 26.0);
  float row = floor(q.x);
  q.y += mod(row, 2.0) * 0.5;
  vec2 f = fract(q) - vec2(0.5);
  float dS = length(f * vec2(0.85, 1.0) + vec2(0.25, 0.0));
  float scale = smoothstep(0.62, 0.35, dS);
  float gap = smoothstep(0.46, 0.6, dS);
  if (vSpike > 0.5) { scale = 0.6; gap = 0.0; }
  vec3 al = mix(vec3(0.018, 0.02, 0.028), vec3(0.075, 0.07, 0.085), scale);
  n = normalize(n + vec3(f.x, 0.0, f.y) * 0.35 * (1.0 - step(0.5, vSpike)));
  float d = max(dot(n, uSunDir), 0.0);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 h = normalize(v + uSunDir);
  vec3 c = al * (vec3(0.4, 0.5, 0.75) * (0.5 + 0.5 * n.y) + vec3(4.0, 1.7, 0.7) * d);
  c += vec3(1.0, 0.45, 0.2) * pow(max(dot(n, h), 0.0), 46.0) * 0.9
    + skyColor(reflect(-v, n) * vec3(1.0, sign(reflect(-v, n).y), 1.0)) * rim * 0.75;
  float pulse = 0.5 + 0.5 * sin(vUv2.x * 42.0 + uTime * 2.4);
  float belly = (1.0 - step(0.5, vSpike)) * smoothstep(0.27, 0.12, abs(vUv2.y - 0.5));
  c += vec3(2.3, 0.36, 0.05) * gap * belly * (0.2 + pulse * 0.8);
  float bd = distance(uBird, vW);
  c += al * vec3(15.0, 8.5, 3.0) / (1.0 + bd * bd * 0.10) * (0.35 + max(dot(n, normalize(uBird - vW)), 0.0));
  c *= smoothstep(-3.0, 3.0, vW.y) * 0.75 + 0.25;
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

const BODY_VERT = /* glsl */ `
${SPINE_GLSL}
varying vec3 vW, vN;
varying vec2 vUv2;
varying float vSpike;
void main() {
  float u = uv.y;
  vec3 c, t, n, b;
  float r;
  frame(u, c, t, n, b, r);
  float a = uv.x * 6.2831853;
  vec3 o = n * cos(a) * 1.06 + b * sin(a) * 0.94;
  vN = normalize(o);
  vW = c + o * r;
  vUv2 = uv.yx;
  vSpike = 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

function createSpikeVert(count: number): string {
  return /* glsl */ `
${SPINE_GLSL}
varying vec3 vW, vN;
varying vec2 vUv2;
varying float vSpike;
void main() {
  float id = float(gl_InstanceID);
  float u = 0.035 + id / ${count}.0 * 0.93;
  vec3 c, t, n, b;
  float r;
  frame(u, c, t, n, b, r);
  float s = r * (0.62 + 0.25 * sin(id * 2.1));
  vec3 p = position;
  vec3 l = b * p.x * s * 0.45 + n * (p.y * s * 1.25 + r * 0.96) + t * (p.z * s + p.y * p.y * s * 0.95);
  vW = c + l;
  vN = normalize(b * normal.x * 1.6 + n * normal.y + t * normal.z);
  vUv2 = vec2(u, 0.0);
  vSpike = 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
}

const HEAD_VERT = /* glsl */ `
varying vec3 vW, vN;
varying vec2 vUv2;
varying float vSpike;
void main() {
  mat4 m = modelMatrix;
  vW = (m * vec4(position, 1.0)).xyz;
  vN = normalize(mat3(m) * normal);
  vUv2 = vec2(position.z * 0.02, 0.0);
  vSpike = 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

export function dragonRadius(u: number): number {
  return 4.3 * Math.pow(Math.min(1, u * 9 + 0.5), 0.8) * Math.pow(1 - u, 0.55) + 0.05;
}

export class PadohaDragon {
  readonly spineTexture: DataTexture;
  readonly bindCenter = new Vector3();

  private readonly data: Float32Array;
  private readonly pts: Vector3[];
  private readonly nor: Vector3[];
  private readonly tan: Vector3[];
  private readonly uSpine: { value: DataTexture };
  private readonly headMat: ShaderMaterial;
  private readonly head: Mesh;
  private readonly headGeometries: BufferGeometry[] = [];
  private readonly headMaterials: ShaderMaterial[] = [];

  private bodyGeo: CylinderGeometry;
  private readonly bodyMat: ShaderMaterial;
  private readonly body: Mesh;

  private spikeGeo: ConeGeometry;
  private spikeMat: ShaderMaterial;
  private spikes: InstancedMesh;
  private detail: DragonDetailConfig;

  private readonly tmpQ = new Vector3();
  private readonly tmpOffset = new Vector3();
  private readonly tmpUp = new Vector3(0, 1, 0);
  private readonly tmpMat = new Matrix4();
  private readonly tmpBin = new Vector3();
  private readonly tmpNrm = new Vector3();
  private readonly tmpAxs = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly shared: SharedUniforms,
    private readonly uBird: { value: Vector3 },
    detail: DragonDetailConfig,
  ) {
    this.detail = detail;
    this.data = new Float32Array(SPINE_SEGMENTS * 2 * 4);
    this.spineTexture = new DataTexture(this.data, SPINE_SEGMENTS, 2, RGBAFormat, FloatType);
    this.spineTexture.minFilter = NearestFilter;
    this.spineTexture.magFilter = NearestFilter;
    this.uSpine = { value: this.spineTexture };

    this.pts = Array.from({ length: SPINE_SEGMENTS }, () => new Vector3());
    this.nor = Array.from({ length: SPINE_SEGMENTS }, () => new Vector3());
    this.tan = Array.from({ length: SPINE_SEGMENTS }, () => new Vector3());

    this.bodyGeo = new CylinderGeometry(1, 1, 1, detail.bodyRadial, detail.bodyHeight, true);
    this.bodyMat = new ShaderMaterial({
      uniforms: { ...shared, uSpine: this.uSpine, uBird: this.uBird },
      side: DoubleSide,
      vertexShader: BODY_VERT,
      fragmentShader: NAGA_FRAG,
    });
    this.body = new Mesh(this.bodyGeo, this.bodyMat);
    this.body.frustumCulled = false;
    this.scene.add(this.body);

    this.spikeGeo = new ConeGeometry(0.42, 1, 5, 4).translate(0, 0.5, 0);
    this.spikeMat = this.buildSpikeMaterial(detail.spikeCount);
    this.spikes = new InstancedMesh(this.spikeGeo, this.spikeMat, detail.spikeCount);
    this.spikes.frustumCulled = false;
    this.scene.add(this.spikes);

    this.headMat = new ShaderMaterial({
      uniforms: { ...shared, uBird: this.uBird },
      side: DoubleSide,
      vertexShader: HEAD_VERT,
      fragmentShader: NAGA_FRAG,
    });
    this.headMaterials.push(this.headMat);
    const built = buildDragonHead(this.headMat);
    this.head = built.mesh;
    this.headGeometries.push(...built.geometries);
    this.headMaterials.push(...built.materials);
    this.scene.add(this.head);
  }

  update(t: number): void {
    for (let i = 0; i < SPINE_SEGMENTS; i++) {
      const s = i * SPINE_SPACING;
      const a = s * 0.052;
      this.pts[i]!.set(
        -34 + s * 0.52 + Math.sin(a * 0.9 + t * 0.2) * 14,
        Math.cos(a * 1.18 - 0.42 + Math.sin(t * 0.3) * 0.05) * 23 + 3 - s * 0.03,
        -52 - Math.sin(a * 0.8) * 34,
      );
    }
    for (let i = 0; i < SPINE_SEGMENTS; i++) {
      const next = this.pts[Math.min(SPINE_SEGMENTS - 1, i + 1)]!;
      const prev = this.pts[Math.max(0, i - 1)]!;
      this.tan[i]!.subVectors(next, prev).normalize();
    }
    this.nor[0]!.set(0, 1, 0).addScaledVector(this.tan[0]!, -this.tan[0]!.y).normalize();
    for (let i = 1; i < SPINE_SEGMENTS; i++) {
      // Transport paralel, lalu ditarik pelan ke atas supaya sirip selalu di punggung.
      const flat = 1 - Math.abs(this.tan[i]!.y);
      const n = this.nor[i]!;
      n.copy(this.nor[i - 1]!);
      n.y += 0.35 * flat;
      n.addScaledVector(this.tan[i]!, -n.dot(this.tan[i]!)).normalize();
    }
    for (let i = 0; i < SPINE_SEGMENTS; i++) {
      const p = this.pts[i]!;
      const n = this.nor[i]!;
      const o = i * 4;
      this.data[o] = p.x;
      this.data[o + 1] = p.y;
      this.data[o + 2] = p.z;
      this.data[o + 3] = dragonRadius(i / (SPINE_SEGMENTS - 1));
      const no = (SPINE_SEGMENTS + i) * 4;
      this.data[no] = n.x;
      this.data[no + 1] = n.y;
      this.data[no + 2] = n.z;
      this.data[no + 3] = 0;
    }
    this.spineTexture.needsUpdate = true;

    this.head.position.copy(this.pts[0]!).addScaledVector(this.tan[0]!, -0.6);
    this.tmpOffset.set(-1.0, -1.6, 2.6);
    this.tmpQ.copy(this.head.position).addScaledVector(this.tan[0]!, -4).add(this.tmpOffset);
    this.tmpUp.set(0, 1, 0);
    this.tmpMat.lookAt(this.head.position, this.tmpQ, this.tmpUp);
    this.head.quaternion.setFromRotationMatrix(this.tmpMat);

    this.bindCenter.copy(this.pts[BIND_SEGMENT]!);
  }

  sampleBindLoop(angle: number, outPos: Vector3, outCenter: Vector3): void {
    const k = BIND_SEGMENT + angle * 0.62;
    const clamped = Math.max(0, Math.min(SPINE_SEGMENTS - 1.001, k));
    const i = Math.floor(clamped);
    const f = clamped - i;
    outCenter.lerpVectors(this.pts[i]!, this.pts[i + 1]!, f);
    this.tmpNrm.lerpVectors(this.nor[i]!, this.nor[i + 1]!, f).normalize();
    this.tmpAxs.lerpVectors(this.tan[i]!, this.tan[i + 1]!, f);
    this.tmpBin.crossVectors(this.tmpAxs, this.tmpNrm).normalize();
    const r = dragonRadius(clamped / (SPINE_SEGMENTS - 1)) + 2.4;
    outPos
      .copy(outCenter)
      .addScaledVector(this.tmpNrm, Math.cos(angle) * r)
      .addScaledVector(this.tmpBin, Math.sin(angle) * r);
  }

  applyDetail(detail: DragonDetailConfig): void {
    if (this.detail.bodyRadial !== detail.bodyRadial || this.detail.bodyHeight !== detail.bodyHeight) {
      const oldBody = this.bodyGeo;
      this.bodyGeo = new CylinderGeometry(1, 1, 1, detail.bodyRadial, detail.bodyHeight, true);
      this.body.geometry = this.bodyGeo;
      oldBody.dispose();
    }
    if (this.detail.spikeCount !== detail.spikeCount) {
      this.scene.remove(this.spikes);
      this.spikes.dispose();
      this.spikeMat.dispose();
      this.spikeMat = this.buildSpikeMaterial(detail.spikeCount);
      this.spikes = new InstancedMesh(this.spikeGeo, this.spikeMat, detail.spikeCount);
      this.spikes.frustumCulled = false;
      this.scene.add(this.spikes);
    }
    this.detail = detail;
  }

  dispose(): void {
    this.scene.remove(this.body);
    this.scene.remove(this.spikes);
    this.scene.remove(this.head);
    this.bodyGeo.dispose();
    this.bodyMat.dispose();
    this.spikes.dispose();
    this.spikeGeo.dispose();
    this.spikeMat.dispose();
    this.spineTexture.dispose();
    for (const g of this.headGeometries) g.dispose();
    for (const m of this.headMaterials) m.dispose();
  }

  private buildSpikeMaterial(count: number): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: { ...this.shared, uSpine: this.uSpine, uBird: this.uBird },
      side: DoubleSide,
      vertexShader: createSpikeVert(count),
      fragmentShader: NAGA_FRAG,
    });
  }
}
