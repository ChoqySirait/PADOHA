import {
  BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Mesh, PlaneGeometry, Scene, ShaderMaterial,
} from 'three';
import { ISLAND } from '../config/world';
import { createRng } from '../core/rng';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { landMaterial } from './rocks';

function noise2(x: number, z: number): number {
  return Math.sin(x * 0.061 + 1.3) * Math.sin(z * 0.073 - 0.4) * 0.5 + Math.sin(x * 0.142 + z * 0.09) * 0.28 + Math.sin(z * 0.21 - x * 0.17) * 0.16 + Math.sin(x * 0.41 + z * 0.33) * 0.06;
}

export function islandHeight(x: number, z: number): number {
  const r = Math.hypot(x, z * 1.16) / ISLAND.radius + noise2(x + 40, z) * 0.16;
  const k = Math.max(0, 1 - r);
  const hill = Math.pow(k, 0.85) * ISLAND.height * (0.72 + 0.62 * noise2(x, z)) + Math.exp(-((x + 14) ** 2 + (z - 6) ** 2) / 420) * 17;
  return r > 1 ? -(r - 1) * 46 : hill;
}

function buildIsland(): BufferGeometry {
  const size = ISLAND.radius * 2.3;
  const g = new PlaneGeometry(size, size, 110, 110).rotateX(-Math.PI / 2);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, islandHeight(p.getX(i), p.getZ(i)));
  }
  g.computeVertexNormals();
  return g;
}

/** Pulau yang bangkit di babak penutup. */
export class Land {
  private readonly islandGeo = buildIsland();
  private readonly islandMat: ShaderMaterial;
  private readonly island: Mesh;
  private rise = 0;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    this.islandMat = landMaterial(shared, { GREEN_LOW: '0.50', GREEN_HIGH: '0.78', ISLAND_SAND: 1 });
    this.island = new Mesh(this.islandGeo, this.islandMat);
    this.island.position.set(ISLAND.x, -ISLAND.depth, ISLAND.z);
    this.island.visible = false;
    scene.add(this.island);
  }

  /** 0 = di dasar danau, 1 = bangkit penuh. */
  setRise(v: number): void {
    this.rise = Math.max(0, Math.min(1, v));
    const k = this.rise * this.rise * (3 - 2 * this.rise);
    this.island.visible = this.rise > 0.001;
    this.island.position.y = -ISLAND.depth * (1 - k) - 1;
  }

  /** Tinggi dasar pulau saat ini. */
  get level(): number {
    return this.island.position.y;
  }

  /** Jari-jari garis pantai saat ini, untuk buih. */
  get shore(): number {
    const under = -this.island.position.y;
    return this.island.visible ? ISLAND.radius * Math.max(0, 1 - Math.pow(Math.max(0, under) / (ISLAND.height * 1.05), 1.2)) * 0.9 : 0;
  }

  dispose(): void {
    this.scene.remove(this.island);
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
