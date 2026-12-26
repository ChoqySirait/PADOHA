import { BackSide, Mesh, Scene, ShaderMaterial, SphereGeometry } from 'three';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';

const SKY_VERT = /* glsl */ `
varying vec3 vD;
void main() {
  vD = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform float uTime;
varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  vec3 c = skyColor(d);
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.14) * 1.5;
    float n = fbm(p * vec2(1.0, 1.7) + uTime * 0.008);
    float cl = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.12, d.y);
    float edge = smoothstep(0.42, 0.55, n) - smoothstep(0.55, 0.75, n);
    float s = pow(max(dot(d, uSunDir), 0.0), 5.0);
    c = mix(c, vec3(0.05, 0.052, 0.08) + vec3(0.9, 0.33, 0.12) * s * 0.45, cl * 0.85);
    c += vec3(1.0, 0.45, 0.18) * edge * s * 0.5 * smoothstep(0.0, 0.12, d.y);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export class SkyDome {
  private readonly geometry: SphereGeometry;
  private material: ShaderMaterial;
  private readonly mesh: Mesh;
  private octaves: number;

  constructor(private readonly scene: Scene, private readonly shared: SharedUniforms, fbmOctaves: number) {
    this.octaves = fbmOctaves;
    this.geometry = new SphereGeometry(2000, 32, 24);
    this.material = this.buildMaterial(fbmOctaves);
    this.mesh = new Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);
  }

  applyOctaves(fbmOctaves: number): void {
    if (this.octaves === fbmOctaves) return;
    const oldMaterial = this.material;
    this.octaves = fbmOctaves;
    this.material = this.buildMaterial(fbmOctaves);
    this.mesh.material = this.material;
    oldMaterial.dispose();
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  private buildMaterial(octaves: number): ShaderMaterial {
    return new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      defines: { FBM_OCTAVES: octaves },
      uniforms: {
        uTime: this.shared.uTime,
        uSunDir: this.shared.uSunDir,
        uStorm: this.shared.uStorm,
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
  }
}
