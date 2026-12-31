import { BufferAttribute, Mesh, PlaneGeometry, Scene, ShaderMaterial } from 'three';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';

const CALDERA_VERT = /* glsl */ `
varying vec3 vW, vN;
void main() {
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const CALDERA_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
varying vec3 vW, vN;
uniform float uTime;
/** Air terjun: garis tipis menuruni tebing pada tiga arah tetap. */
float fall(float a, float at, float w) {
  float d = abs(a - at + (noise(vec2(vW.y * 0.045, at * 9.0)) - 0.5) * 0.0055) / (w * (0.45 + 0.75 * smoothstep(110.0, 0.0, vW.y)));
  return smoothstep(1.0, 0.25, d);
}
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 ng = normalize(vN), n = ng;
  float dist = distance(cameraPosition, vW);
  float r = fbm(vW.xz * 0.05 + vW.y * 0.03);
  float layer = fbm(vec2(vW.y * 0.10 + r * 2.2, (vW.x + vW.z) * 0.010));
  float ledge = smoothstep(0.42, 0.60, fract(vW.y * 0.055 + r * 0.9));
  float e = 0.12;
  vec2 q = vW.xz * 0.16 + vW.y * 0.11;
  float g0 = fbm(q), gx = fbm(q + vec2(e, 0.0)), gz = fbm(q + vec2(0.0, e));
  float steep = smoothstep(0.86, 0.60, ng.y + (r - 0.5) * 0.24);
  float wood = (1.0 - steep) * smoothstep(210.0, 90.0, vW.y + r * 60.0) * smoothstep(2.0, 7.0, vW.y);
  // Tajuk pohon: gumpalan rapat dengan puncak terang dan sela gelap.
  vec2 t = vW.xz * 0.24;
  float c0 = noise(t) * 0.6 + noise(t * 2.3) * 0.4, cx = noise(t + vec2(0.3, 0.0)) * 0.6 + noise(t * 2.3 + vec2(0.69, 0.0)) * 0.4, cz = noise(t + vec2(0.0, 0.3)) * 0.6 + noise(t * 2.3 + vec2(0.0, 0.69)) * 0.4;
  float soft = 1.0 / (1.0 + dist * 0.0035);
  n = normalize(n + vec3(g0 - gx, 0.0, g0 - gz) * mix(2.0, 7.5, steep) * soft + vec3(c0 - cx, 0.0, c0 - cz) * 3.6 * wood * soft);
  vec3 rock = mix(vec3(0.050, 0.046, 0.048), vec3(0.185, 0.145, 0.115), layer * 0.75 + ledge * 0.3) * (0.62 + 0.75 * g0);
  vec3 grass = mix(vec3(0.045, 0.066, 0.026), vec3(0.115, 0.108, 0.046), r);
  vec3 tree = mix(vec3(0.010, 0.022, 0.012), vec3(0.044, 0.070, 0.026), c0 * c0 * 1.5) * (0.75 + 0.6 * r);
  vec3 al = mix(mix(grass, tree, wood * smoothstep(0.36, 0.52, r + c0 * 0.14)), rock, steep);
  al = mix(al, vec3(0.10, 0.085, 0.066), smoothstep(5.0, 1.0, vW.y + r * 3.0));
  float a = atan(vW.z + 40.0, vW.x);
  float w = max(max(fall(a, -2.18, 0.0075), fall(a, -1.22, 0.0055)), fall(a, -0.35, 0.0065));
  w *= smoothstep(1.0, 5.0, vW.y) * smoothstep(118.0, 96.0, vW.y + r * 24.0);
  w *= 0.45 + 0.55 * noise(vec2(a * 2600.0, vW.y * 0.16 + uTime * 2.6));
  float ao = mix(1.0, 0.45 + 0.75 * c0, wood * soft) * mix(1.0, 0.6 + 0.6 * g0, steep);
  float d = max(dot(n, uSunDir), 0.0) * smoothstep(-0.05, 0.25, dot(ng, uSunDir) + 0.12);
  vec3 sky = uAmbTint * vec3(0.30, 0.38, 0.58);
  vec3 c = al * ((sky * (0.35 + 0.65 * n.y)) * ao + uSunTint * vec3(4.6, 2.0, 0.85) * d + vec3(1.0, 1.1, 1.5) * uFlash + vec3(3.2, 0.62, 0.10) * uMagma * exp(-max(vW.y, 0.0) * 0.022));
  c = mix(c, (sky * 1.5 + uSunTint * vec3(1.3, 0.75, 0.45) * 0.35) * 1.05, w * 0.68 * (1.0 - uMagma * 0.7));
  c = applyFog(c, vW, cameraPosition);
  // Selimut kabut pagi yang menggenang di kaki lereng
  float pool = exp(-max(vW.y - 1.0, 0.0) * 0.050) * smoothstep(120.0, 420.0, dist) * (0.45 + 0.55 * fbm(vec2(a * 9.0 + uTime * 0.01, vW.y * 0.05)));
  vec3 vd = normalize(vW - cameraPosition);
  c = mix(c, skyColor(normalize(vec3(vd.x, 0.06, vd.z))) * 1.06, pool * 0.62 * (1.0 - uMagma * 0.6));
  gl_FragColor = vec4(c, 1.0);
}`;

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let a = x - i;
  let b = y - j;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  return (hash2(i, j) * (1 - a) + hash2(i + 1, j) * a) * (1 - b)
    + (hash2(i, j + 1) * (1 - a) + hash2(i + 1, j + 1) * a) * b;
}

function ridgeNoise(x: number, y: number): number {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let w = 1;
  for (let o = 0; o < 6; o++) {
    let n = 1 - Math.abs(valueNoise(x * f + o * 17, y * f) * 2 - 1);
    n *= n * w;
    w = Math.min(1, n * 2);
    s += n * a;
    f *= 2.03;
    a *= 0.44;
  }
  return s;
}

/** Tinggi lereng kaldera. Dipakai juga untuk menaruh pohon dan rumah. */
export function calderaHeight(x: number, z: number): number {
  const wx = x + (valueNoise(x * 0.011 + 5, z * 0.011) - 0.5) * 70;
  const wz = z + (valueNoise(x * 0.011, z * 0.011 + 8) - 0.5) * 70;
  const r = Math.hypot(x, z) + (valueNoise(x * 0.006, z * 0.006) - 0.5) * 220;
  const rim = Math.min(1, Math.max(0, (r - 430) / 330));
  const s = rim * rim * (3 - 2 * rim);
  const ridge = ridgeNoise(wx * 0.0042 + 9, wz * 0.0042 + 4);
  // Alur erosi memotong lereng dan paling dalam di tengah lereng.
  const gully = Math.abs(valueNoise(wx * 0.021 + 31, wz * 0.021) - 0.5) * 2;
  const cut = (1 - gully) * (1 - gully) * 30 * s * (1 - s * 0.45);
  const shelf = Math.min(1, Math.max(0, (r - 415) / 40)) * (1 - s) * 5;
  return -14 + s * (58 + valueNoise(x * 0.0035 + 3, z * 0.0035) * 62 + ridge * 150) - cut + shelf + s * valueNoise(x * 0.05, z * 0.05) * 7;
}

function buildCalderaGeometry(segments: number): PlaneGeometry {
  const g = new PlaneGeometry(1900, 1900, segments, segments).rotateX(-Math.PI / 2);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, calderaHeight(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

export class CalderaRing {
  private geometry: PlaneGeometry;
  private material: ShaderMaterial;
  private readonly mesh: Mesh;
  private segments: number;
  private octaves: number;

  constructor(
    private readonly scene: Scene,
    private readonly shared: SharedUniforms,
    segments: number,
    fbmOctaves: number,
  ) {
    this.segments = segments;
    this.octaves = fbmOctaves;
    this.geometry = buildCalderaGeometry(segments);
    this.material = this.buildMaterial(fbmOctaves);
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.renderOrder = 4;
    this.scene.add(this.mesh);
  }

  applyDetail(segments: number, fbmOctaves: number): void {
    if (this.segments !== segments) {
      const oldGeometry = this.geometry;
      this.segments = segments;
      this.geometry = buildCalderaGeometry(segments);
      this.mesh.geometry = this.geometry;
      oldGeometry.dispose();
    }
    if (this.octaves !== fbmOctaves) {
      const oldMaterial = this.material;
      this.octaves = fbmOctaves;
      this.material = this.buildMaterial(fbmOctaves);
      this.mesh.material = this.material;
      oldMaterial.dispose();
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  private buildMaterial(octaves: number): ShaderMaterial {
    return new ShaderMaterial({
      defines: { FBM_OCTAVES: octaves },
      uniforms: { ...this.shared },
      vertexShader: CALDERA_VERT,
      fragmentShader: CALDERA_FRAG,
    });
  }
}
