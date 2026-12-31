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
uniform float uTime, uStorm;
varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  vec3 c = skyColor(d);
  if (d.y > -0.02) {
    float y = max(d.y, 0.0);
    float cover = clamp((uStorm - 1.0) * 0.22 + uCloud, -0.16, 0.40);
    // Dua lapis awan: awan tinggi tipis dan gumpalan rendah yang tebal dan bercahaya di tepinya.
    vec2 hi = d.xz / (y + 0.22) * 0.9 + uTime * vec2(0.004, 0.002);
    float cir = fbm(hi * vec2(0.8, 3.2));
    vec2 p = d.xz / (y + 0.13) * 1.25 + uTime * vec2(0.010, 0.004);
    vec2 warp = vec2(fbm(p * 0.7), fbm(p * 0.7 + 7.3)) - 0.5;
    float n = fbm(p * vec2(1.0, 1.5) + warp * (0.4 + 1.0 * smoothstep(0.0, 0.35, y)));
    vec2 sl = normalize(uSunDir.xz) * 0.16;
    float n2 = fbm((p + sl) * vec2(1.0, 1.5) + warp * (0.4 + 1.0 * smoothstep(0.0, 0.35, y)));
    float dens = smoothstep(0.47 - cover, 0.74 - cover * 0.5, n);
    float lit = clamp((n - n2) * 4.2 + 0.42, 0.0, 1.0);
    float s = max(dot(d, uSunDir), 0.0);
    float glow = pow(s, 4.0);
    vec3 shade = mix(vec3(0.045, 0.045, 0.070) * uAmbTint, vec3(0.20, 0.105, 0.085) * uSunTint, glow);
    vec3 light = mix(vec3(0.21, 0.165, 0.19) * uAmbTint, vec3(1.55, 0.66, 0.27) * uSunTint, glow);
    vec3 cloud = mix(shade, light, lit * lit) + uSunTint * vec3(1.5, 0.62, 0.22) * pow(s, 9.0) * (1.0 - dens) * dens * 2.6;
    cloud += vec3(0.6, 0.68, 0.95) * uFlash * (0.4 + lit);
    cloud += vec3(0.55, 0.10, 0.02) * uMagma * smoothstep(0.35, 0.0, d.y) * dens * 0.35;
    // Saat udara pekat, kaki awan larut ke kabut yang sama dengan lereng gunung.
    float thick = smoothstep(0.0019, 0.0032, uFogDensity);
    float fade = smoothstep(0.02 * thick, mix(0.10, 0.62, thick), d.y);
    c = mix(c, light * 0.75, smoothstep(0.5, 0.85, cir) * 0.35 * fade);
    c = mix(c, cloud, dens * 0.93 * fade);
    // Cakram matahari
    c += uSunTint * vec3(14.0, 6.4, 2.6) * smoothstep(0.99955, 0.99985, s) * (1.0 - dens * 0.85);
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
    // Langit paling akhir: hanya piksel yang benar-benar terlihat yang dihitung.
    this.mesh.renderOrder = 5;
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
      uniforms: { ...this.shared },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
  }
}
