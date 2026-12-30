import { InstancedMesh, Matrix4, Mesh, Quaternion, Scene, ShaderMaterial, Vector3 } from 'three';
import { ARCH, ROCKS } from '../config/world';
import { createRng } from '../core/rng';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { meshFromSdf, Sdf, smin } from './surface-nets';

export const LAND_VERT = /* glsl */ `
varying vec3 vW, vN, vG;
void main() {
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vW = (m * vec4(position, 1.0)).xyz;
  // Pola batu ikut bergerak bersama pulau yang bangkit.
  vG = vW - vec3(0.0, modelMatrix[3].y, 0.0);
  vN = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

export const LAND_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
varying vec3 vW, vN, vG;
float ridged(vec2 p) { return 1.0 - abs(noise(p) * 2.0 - 1.0); }
/** Tinggi permukaan batu: retak besar, patahan, dan butiran halus. */
float rockH(vec2 p) {
  float warp = noise(p * 0.21 + 3.0) * 2.4;
  float crack = pow(ridged(p * vec2(0.42, 0.17) + warp), 9.0) + 0.6 * pow(ridged(p.yx * vec2(0.36, 0.13) + warp + 7.0), 11.0);
#ifdef ISLAND_SAND
  crack *= 0.10;
#endif
  return fbm(p * 0.45 + warp * 0.3) * 1.15 + noise(p * 2.7) * 0.20 + noise(p * 7.5) * 0.09 - crack * 0.17;
}
void main() {
  if (uClip > 0.5 && vW.y < -0.2) discard;
  vec3 ng = normalize(vN), n = ng, v = normalize(cameraPosition - vW);
  vec3 b3 = pow(abs(ng), vec3(4.0)); b3 /= b3.x + b3.y + b3.z;
  vec2 px = vG.zy, py = vG.xz, pz = vG.xy;
  float hX = rockH(px), hY = rockH(py), hZ = rockH(pz), h = dot(b3, vec3(hX, hY, hZ));
  float dist = distance(cameraPosition, vW), soft = 1.0 / (1.0 + dist * 0.010);
  const float E = 0.22;
  vec3 g = vec3(0.0);
  if (b3.x > 0.12 && dist < 240.0) g += b3.x * vec3(0.0, rockH(px + vec2(0.0, E)) - hX, rockH(px + vec2(E, 0.0)) - hX);
  if (b3.y > 0.12 && dist < 240.0) g += b3.y * vec3(rockH(py + vec2(E, 0.0)) - hY, 0.0, rockH(py + vec2(0.0, E)) - hY);
  if (b3.z > 0.12 && dist < 240.0) g += b3.z * vec3(rockH(pz + vec2(E, 0.0)) - hZ, rockH(pz + vec2(0.0, E)) - hZ, 0.0);
  n = normalize(n - g / E * 0.62 * soft);
  float a = fbm(vG.xz * 0.12 + vG.y * 0.09), fineN = noise(vG.xz * 3.1 + vG.y * 2.3);
  float bed = noise(vec2(vG.y * 0.55 + a * 2.6, a * 3.0));
  vec3 rock = mix(vec3(0.040, 0.038, 0.041), vec3(0.150, 0.126, 0.106), clamp(h * 0.75 + bed * 0.35, 0.0, 1.0));
  rock = mix(rock, vec3(0.150, 0.098, 0.062), smoothstep(0.55, 0.95, a + bed * 0.25) * 0.28);
  // Lumut kerak pucat dan lumut hijau di bidang yang menengadah.
  rock = mix(rock, vec3(0.20, 0.205, 0.165), smoothstep(0.66, 0.78, noise(vG.xz * 0.8 + vG.y * 0.6)) * smoothstep(0.0, 0.5, n.y) * 0.4);
  vec3 moss = mix(vec3(0.024, 0.042, 0.014), vec3(0.090, 0.104, 0.032), fineN * 0.6 + a * 0.5);
  float green = smoothstep(GREEN_LOW, GREEN_HIGH, n.y + (a - 0.5) * 0.6 + (h - 0.6) * 0.35) * smoothstep(1.5, 6.0, vW.y);
  vec3 al = mix(rock, moss, green);
#ifdef ISLAND_SAND
  float c0 = noise(vG.xz * 0.75) * 0.35 + noise(vG.xz * 2.4) * 0.35 + noise(vG.xz * 6.5) * 0.30;
  al = mix(al, mix(vec3(0.016, 0.034, 0.014), vec3(0.060, 0.090, 0.028), c0), green * smoothstep(0.42, 0.60, a + c0 * 0.12));
  al = mix(vec3(0.25, 0.195, 0.140) * (0.75 + 0.4 * fineN), al, smoothstep(1.4, 4.4, vW.y + a * 2.6));
#endif
  float wet = smoothstep(4.8, 0.3, vW.y + (a - 0.5) * 4.0) * (1.0 - uMagma * 0.7);
  al *= mix(1.0, 0.40, wet);
  float ao = (0.40 + 0.60 * smoothstep(-0.7, 0.8, n.y)) * mix(0.42, 1.0, smoothstep(0.10, 0.62, h));
  float d = max(dot(n, uSunDir), 0.0) * smoothstep(-0.10, 0.18, dot(ng, uSunDir));
  vec3 sun = uSunTint * vec3(4.8, 2.15, 0.95);
  vec3 c = al * (uAmbTint * mix(vec3(0.15, 0.13, 0.13), vec3(0.34, 0.42, 0.62), 0.5 + 0.5 * n.y) * ao + sun * d * mix(0.55, 1.0, ao) + vec3(1.0, 1.1, 1.5) * uFlash
    + vec3(2.5, 0.42, 0.05) * uMagma * exp(-max(vW.y, 0.0) * 0.115) * (0.75 - 0.45 * n.y));
  float f = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 r = reflect(-v, n);
  c += skyColor(normalize(vec3(r.x, abs(r.y) + 0.05, r.z))) * (0.04 + f * 0.5) * wet * 0.6 * (1.0 - uMagma);
  c += sun * pow(max(dot(n, normalize(v + uSunDir)), 0.0), 60.0) * wet * 0.25;
  c += sun * al * f * pow(max(dot(-v, uSunDir), 0.0), 2.0) * 1.2;
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

const wob = (x: number, y: number, z: number): number =>
  Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 1.7 + z * 2.3) * 0.5 + Math.sin(x * 4.7 - z * 3.9) * Math.sin(y * 3.1 + x) * 0.25 + Math.sin(z * 9.1 + y * 6.3) * Math.sin(x * 8.3) * 0.1;

/** Gelombang segitiga: lipatan tajam yang membentuk bidang patah, bukan benjolan lunak. */
const tri = (v: number): number => Math.abs(((v % 1) + 1) % 1 - 0.5) * 4 - 1;

/** Batu satuan: jari-jari dasar sekitar 1, tinggi sekitar 3,9. Setiap benih menghasilkan patahan berbeda. */
function crag(seed: number): Sdf {
  const rng = createRng(seed);
  const spires = Array.from({ length: 4 }, (_, i) => {
    const a = rng() * Math.PI * 2;
    const o = i === 0 ? 0.08 : 0.42 + rng() * 0.34;
    const top = i === 0 ? 3.75 : 1.0 + rng() * 2.2;
    return { x: Math.cos(a) * o, z: Math.sin(a) * o, top, r: i === 0 ? 0.80 : 0.36 + rng() * 0.26, lx: (rng() - 0.5) * 0.24, lz: (rng() - 0.5) * 0.24, taper: 0.45 + rng() * 0.3 };
  });
  const cuts = Array.from({ length: 26 }, () => {
    const a = rng() * Math.PI * 2;
    const tilt = -0.15 + rng() * 0.75;
    const y = rng() * 3.7;
    const len = Math.hypot(1, tilt);
    return [Math.cos(a) / len, tilt / len, Math.sin(a) / len, ((1.06 - 0.19 * y) * (0.72 + rng() * 0.36) + tilt * y) / len] as const;
  });
  return (x, y, z) => {
    let d = 1e9;
    for (const s of spires) {
      const k = Math.max(0, Math.min(1, y / s.top));
      const px = x - s.x - s.lx * y;
      const pz = z - s.z - s.lz * y;
      // Penampang persegi-lima yang kasar, bukan lingkaran.
      const ang = Math.atan2(pz, px);
      const facet = Math.cos(((ang * 5) / (Math.PI * 2) - Math.round((ang * 5) / (Math.PI * 2))) * ((Math.PI * 2) / 5));
      const e = Math.max(Math.hypot(px, pz) * (0.35 + 0.65 * facet) - s.r * (1 - s.taper * k), (y - s.top) * 0.8 + px * 0.35 - pz * 0.2);
      d = smin(d, e, 0.10);
    }
    for (const [nx, ny, nz, c] of cuts) d = Math.max(d, nx * x + ny * y + nz * z - c);
    const strata = Math.abs(((y * 2.3 + x * 0.35 + wob(x, y, z) * 0.3) % 1) - 0.5) * 0.055;
    const planes = tri(x * 0.71 + y * 0.33 + z * 0.22 + seed) * 0.055 + tri(z * 0.83 - y * 0.29 + x * 0.31) * 0.05;
    return Math.max((d + wob(x * 1.7, y * 1.4, z * 1.7) * 0.030 + planes + strata) * 0.68, -y - 1);
  };
}

function archSdf(x: number, y: number, z: number): number {
  let d = 1e9;
  for (let i = 1; i < ARCH.length; i++) {
    const a = ARCH[i - 1]!;
    const b = ARCH[i]!;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const k = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)));
    const e = Math.hypot(x - a[0] - ux * k, y - a[1] - uy * k, (z - a[2] - uz * k) * 1.08) - (a[3] + (b[3] - a[3]) * k);
    d = smin(d, e, 4);
  }
  const strata = tri(y * 0.115 + x * 0.018 + tri(x * 0.05 + z * 0.07) * 0.10) * 0.55;
  const planes = tri(x * 0.083 + y * 0.051 + z * 0.031) * 1.25 + tri(y * 0.071 - z * 0.112 + x * 0.027) * 1.05 + tri(z * 0.147 + x * 0.061 - y * 0.039) * 0.8;
  const chips = tri(x * 0.21 - y * 0.17) * tri(z * 0.24 + y * 0.13) * 0.45;
  return (d + planes * 0.75 + strata + chips - 0.2) * 0.62;
}

export function landMaterial(shared: SharedUniforms, defines: Record<string, string | number>): ShaderMaterial {
  return new ShaderMaterial({
    defines: { FBM_OCTAVES: 3, ...defines }, uniforms: { ...shared }, vertexShader: LAND_VERT, fragmentShader: LAND_FRAG,
  });
}

/** Batu karang dengan tiga bentuk berbeda dan gerbang batu alam. */
export class Rocks {
  private readonly mat: ShaderMaterial;
  private readonly crags: InstancedMesh[];
  private readonly arch: Mesh;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    this.mat = landMaterial(shared, { GREEN_LOW: '0.58', GREEN_HIGH: '0.92' });
    const q = new Quaternion();
    const m = new Matrix4();
    const up = new Vector3(0, 1, 0);
    this.crags = [131, 58, 317].map((seed, v) => {
      const list = ROCKS.filter((_, i) => i % 3 === v);
      const mesh = new InstancedMesh(meshFromSdf(crag(seed), [-1.7, -0.8, -1.7], [1.7, 4.2, 1.7], 0.105), this.mat, list.length);
      list.forEach(([x, z, r, h, a], i) => {
        m.compose(new Vector3(x, -1.5, z), q.setFromAxisAngle(up, a), new Vector3(r, h / 3.7, r));
        mesh.setMatrixAt(i, m);
      });
      mesh.frustumCulled = false;
      return mesh;
    });
    this.arch = new Mesh(meshFromSdf(archSdf, [-66, -8, -37], [37, 50, -3], 1.2), this.mat);
    scene.add(...this.crags, this.arch);
  }

  dispose(): void {
    this.scene.remove(...this.crags, this.arch);
    for (const c of this.crags) {
      c.geometry.dispose();
      c.dispose();
    }
    this.arch.geometry.dispose();
    this.mat.dispose();
  }
}
