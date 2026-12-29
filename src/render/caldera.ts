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
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 n = normalize(vN);
  float dist = distance(cameraPosition, vW);
  float r = fbm(vW.xz * 0.05 + vW.y * 0.03);
  float layer = fbm(vec2(vW.y * 0.32 + r * 3.0, (vW.x + vW.z) * 0.012));
  float g0 = fbm(vW.xz * 0.16 + vW.y * 0.11), gx = fbm(vW.xz * 0.16 + vW.y * 0.11 + vec2(0.12, 0.0)), gz = fbm(vW.xz * 0.16 + vW.y * 0.11 + vec2(0.0, 0.12));
  n = normalize(n + vec3(g0 - gx, 0.0, g0 - gz) * 5.5 / (1.0 + dist * 0.02) + vec3(0.0, (layer - 0.5) * 0.5, 0.0) * (1.0 - n.y));
  vec3 rock = mix(vec3(0.045, 0.040, 0.044), vec3(0.150, 0.110, 0.088), layer) * (0.7 + 0.6 * r);
  vec3 grass = mix(vec3(0.028, 0.050, 0.026), vec3(0.075, 0.080, 0.034), r);
  vec3 al = mix(rock, grass, smoothstep(0.66, 0.84, n.y + (r - 0.5) * 0.25) * smoothstep(170.0, 40.0, vW.y));
  al = mix(al, vec3(0.03, 0.028, 0.028), smoothstep(5.0, 0.5, vW.y));
  float d = max(dot(n, uSunDir), 0.0);
  vec3 c = al * (uAmbTint * vec3(0.30, 0.38, 0.58) * (0.35 + 0.65 * n.y) + uSunTint * vec3(4.6, 2.0, 0.85) * d + vec3(1.0, 1.1, 1.5) * uFlash + vec3(3.2, 0.62, 0.10) * uMagma * exp(-max(vW.y, 0.0) * 0.022));
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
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

function buildCalderaGeometry(segments: number): PlaneGeometry {
  const g = new PlaneGeometry(1900, 1900, segments, segments).rotateX(-Math.PI / 2);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z) + (valueNoise(x * 0.006, z * 0.006) - 0.5) * 220;
    const rim = Math.min(1, Math.max(0, (r - 430) / 330));
    const s = rim * rim * (3 - 2 * rim);
    p.setY(
      i,
      -14 + s * (70 + valueNoise(x * 0.0035 + 3, z * 0.0035) * 70 + ridgeNoise(x * 0.0034 + 9, z * 0.0034 + 4) * 95),
    );
  }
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
