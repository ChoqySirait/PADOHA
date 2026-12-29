import {
  BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector3,
} from 'three';
import { ISLAND, ROCKS } from '../config/world';
import { createRng } from '../core/rng';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { meshFromSdf, smin } from './surface-nets';

const LAND_VERT = /* glsl */ `
varying vec3 vW, vN;
void main() {
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vW = (m * vec4(position, 1.0)).xyz;
  vN = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const LAND_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
varying vec3 vW, vN;
void main() {
  if (uClip > 0.5 && vW.y < -0.2) discard;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
  vec2 q = abs(n.y) > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y * 1.6);
  float a = fbm(q * 0.33), b = fbm(q * 1.3 + 4.0), e = 0.10;
  float hx = fbm(q * 0.9 + vec2(e, 0.0)) - fbm(q * 0.9 - vec2(e, 0.0)), hy = fbm(q * 0.9 + vec2(0.0, e)) - fbm(q * 0.9 - vec2(0.0, e));
  float near = 1.0 / (1.0 + distance(cameraPosition, vW) * 0.012);
  n = normalize(n + (abs(n.y) > 0.6 ? vec3(-hx, 0.0, -hy) : vec3(-hx, -hy, hx)) * 2.6 * near);
  float strata = smoothstep(0.35, 0.65, fract(vW.y * 0.17 + a * 1.4));
  vec3 rock = mix(vec3(0.050, 0.046, 0.048), vec3(0.155, 0.122, 0.098), a * 0.7 + strata * 0.35) * (0.6 + 0.8 * b);
  vec3 moss = mix(vec3(0.030, 0.052, 0.020), vec3(0.092, 0.110, 0.036), b);
  float green = smoothstep(GREEN_LOW, GREEN_HIGH, n.y + (a - 0.5) * 0.5) * smoothstep(1.5, 6.0, vW.y);
  vec3 al = mix(rock, moss, green);
#ifdef ISLAND_SAND
  al = mix(al, mix(vec3(0.030, 0.062, 0.024), vec3(0.055, 0.085, 0.028), b), green * smoothstep(0.45, 0.62, fbm(vW.xz * 0.16)));
  al = mix(vec3(0.30, 0.235, 0.165) * (0.8 + 0.3 * b), al, smoothstep(1.6, 4.2, vW.y + a * 2.0));
#endif
  float wet = smoothstep(4.5, 0.4, vW.y + (a - 0.5) * 3.0);
  al *= mix(1.0, 0.42, wet);
  float ao = 0.45 + 0.55 * smoothstep(-0.6, 0.8, n.y);
  float d = max(dot(n, uSunDir), 0.0);
  vec3 sun = uSunTint * vec3(4.8, 2.15, 0.95);
  vec3 c = al * (uAmbTint * mix(vec3(0.14, 0.12, 0.12), vec3(0.32, 0.40, 0.60), 0.5 + 0.5 * n.y) * ao + sun * d + vec3(1.0, 1.1, 1.5) * uFlash + vec3(3.0, 0.58, 0.09) * uMagma * exp(-max(vW.y, 0.0) * 0.06) * (0.7 - 0.3 * n.y));
  float f = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += skyColor(normalize(vec3(reflect(-v, n).x, abs(reflect(-v, n).y) + 0.05, reflect(-v, n).z))) * (0.04 + f * 0.5) * wet * 0.6;
  c += sun * pow(max(dot(n, normalize(v + uSunDir)), 0.0), 60.0) * wet * 0.25;
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

const wob = (x: number, y: number, z: number): number =>
  Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 1.7 + z * 2.3) * 0.5 + Math.sin(x * 4.7 - z * 3.9) * Math.sin(y * 3.1 + x) * 0.25 + Math.sin(z * 9.1 + y * 6.3) * Math.sin(x * 8.3) * 0.1;

/** Bidang potong acak yang memberi batu sisi-sisi patah. */
const CUTS: readonly (readonly [number, number, number, number])[] = (() => {
  const rng = createRng(97);
  return Array.from({ length: 22 }, () => {
    const a = rng() * Math.PI * 2;
    const tilt = 0.10 + rng() * 0.34;
    const y = rng() * 3.9;
    const n = Math.hypot(1, tilt);
    const reach = (1.02 - 0.17 * y) * (0.74 + rng() * 0.30);
    return [Math.cos(a) / n, tilt / n, Math.sin(a) / n, (reach + tilt * y) / n] as const;
  });
})();

/** Menara batu satuan: jari-jari dasar sekitar 1, tinggi sekitar 3,9. */
function rockSdf(x: number, y: number, z: number): number {
  const t = Math.max(0, Math.min(1, y / 4));
  let d = Math.hypot(x - t * 0.25, z + t * 0.12) - (1.12 - 0.55 * t);
  for (const [nx, ny, nz, c] of CUTS) d = Math.max(d, nx * (x - t * 0.25) + ny * y + nz * (z + t * 0.12) - c);
  d = Math.max(d, y * 0.92 + x * 0.38 - 3.5, y * 0.94 - z * 0.30 - 3.62);
  // Bahu batu yang lebih rendah menempel di kaki menara.
  let e = Math.hypot(x + 0.78, z - 0.42) - (0.72 - 0.16 * Math.max(0, y));
  e = Math.max(e, y * 0.9 - x * 0.45 - 1.95, -0.7 * x + 0.3 * y + 0.65 * z - 1.32, 0.86 * z + 0.3 * y - 1.05);
  d = smin(d, e, 0.12);
  return Math.max((d + wob(x * 1.3, y * 1.1, z * 1.3) * 0.07 + Math.sin(y * 7.3 + x * 1.7 + z) * 0.018) * 0.75, -y - 1);
}

function noise2(x: number, z: number): number {
  return Math.sin(x * 0.061 + 1.3) * Math.sin(z * 0.073 - 0.4) * 0.5 + Math.sin(x * 0.142 + z * 0.09) * 0.28 + Math.sin(z * 0.21 - x * 0.17) * 0.16 + Math.sin(x * 0.41 + z * 0.33) * 0.06;
}

function buildIsland(): BufferGeometry {
  const size = ISLAND.radius * 2.3;
  const g = new PlaneGeometry(size, size, 110, 110).rotateX(-Math.PI / 2);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x * 1.0, z * 1.16) / ISLAND.radius + noise2(x + 40, z) * 0.16;
    const k = Math.max(0, 1 - r);
    const hill = Math.pow(k, 0.85) * ISLAND.height * (0.72 + 0.62 * noise2(x, z)) + Math.exp(-((x + 14) ** 2 + (z - 6) ** 2) / 420) * 17;
    p.setY(i, r > 1 ? -(r - 1) * 46 : hill);
  }
  g.computeVertexNormals();
  return g;
}

/** Batu karang tetap dan pulau yang bangkit di babak penutup. */
export class Land {
  private readonly rockGeo = meshFromSdf(rockSdf, [-1.9, -0.8, -1.6], [1.7, 4.3, 1.6], 0.075);
  private readonly rockMat: ShaderMaterial;
  private readonly rocks: InstancedMesh;
  private readonly islandGeo = buildIsland();
  private readonly islandMat: ShaderMaterial;
  private readonly island: Mesh;
  private rise = 0;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    const mat = (defines: Record<string, string | number>): ShaderMaterial => new ShaderMaterial({
      defines: { FBM_OCTAVES: 3, ...defines }, uniforms: { ...shared }, vertexShader: LAND_VERT, fragmentShader: LAND_FRAG,
    });
    this.rockMat = mat({ GREEN_LOW: '0.62', GREEN_HIGH: '0.9' });
    this.rocks = new InstancedMesh(this.rockGeo, this.rockMat, ROCKS.length);
    this.rocks.frustumCulled = false;
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    ROCKS.forEach(([x, z, r, h, a], i) => {
      m.compose(new Vector3(x, -1.5, z), q.setFromAxisAngle(up, a), new Vector3(r, h / 3.9, r));
      this.rocks.setMatrixAt(i, m);
    });
    this.islandMat = mat({ GREEN_LOW: '0.50', GREEN_HIGH: '0.78', ISLAND_SAND: 1 });
    this.island = new Mesh(this.islandGeo, this.islandMat);
    this.island.position.set(ISLAND.x, -ISLAND.depth, ISLAND.z);
    this.island.visible = false;
    scene.add(this.rocks, this.island);
  }

  /** 0 = di dasar danau, 1 = bangkit penuh. */
  setRise(v: number): void {
    this.rise = Math.max(0, Math.min(1, v));
    const k = this.rise * this.rise * (3 - 2 * this.rise);
    this.island.visible = this.rise > 0.001;
    this.island.position.y = -ISLAND.depth * (1 - k) - 1;
  }

  /** Jari-jari garis pantai saat ini, untuk buih. */
  get shore(): number {
    const under = -this.island.position.y;
    return this.island.visible ? ISLAND.radius * Math.max(0, 1 - Math.pow(Math.max(0, under) / (ISLAND.height * 1.05), 1.2)) * 0.9 : 0;
  }

  dispose(): void {
    this.scene.remove(this.rocks, this.island);
    this.rocks.dispose();
    this.rockGeo.dispose();
    this.rockMat.dispose();
    this.islandGeo.dispose();
    this.islandMat.dispose();
  }
}

/** Kawanan burung jauh yang membuat langit terasa hidup. */
export class Flock {
  private readonly geo = new BufferGeometry();
  private readonly mat: ShaderMaterial;
  private readonly mesh: InstancedMesh;

  constructor(private readonly scene: Scene, shared: SharedUniforms, count = 34) {
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.5, -1.7, 0, 0.35, 0, 0, 0.3, 0, 0, -0.5, 0, 0, 0.3, 1.7, 0, 0.35]), 3));
    const rng = createRng(61);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rng();
    this.geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    this.mat = new ShaderMaterial({
      uniforms: { ...shared, uShow: { value: 1 } }, side: DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime; varying vec3 vW;
        void main() {
          float g = floor(aSeed.x * 3.0);
          float a = uTime * (0.045 + g * 0.012) + g * 2.1 + (aSeed.y - 0.5) * 0.30;
          float r = 120.0 + g * 45.0 + aSeed.z * 26.0;
          vec3 c = vec3(cos(a) * r, 44.0 + g * 16.0 + aSeed.w * 14.0 + sin(uTime * 0.4 + aSeed.y * 6.0) * 3.0, -115.0 + sin(a) * r);
          vec3 f = vec3(-sin(a), 0.0, cos(a)), s = vec3(cos(a), 0.0, sin(a));
          float flap = sin(uTime * (7.0 + aSeed.w * 3.0) + aSeed.z * 20.0) * 0.55;
          vec3 p = c + s * position.x * 0.9 + f * -position.z * 0.9 + vec3(0.0, abs(position.x) * flap, 0.0);
          vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `${ATMOSPHERE_GLSL} varying vec3 vW; void main(){ gl_FragColor = vec4(applyFog(uAmbTint * vec3(0.022, 0.022, 0.028), vW, cameraPosition), 1.0); }`,
    });
    this.mesh = new InstancedMesh(this.geo, this.mat, count);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
