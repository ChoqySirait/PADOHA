import { DataTexture, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from 'three';
import { WaterDetailConfig } from '../config/graphics';
import { WAVE_GLSL } from '../game/waves';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';
import { SPINE_GLSL } from './dragon';

const WATER_VERT = /* glsl */ `
${WAVE_GLSL}
uniform float uTime, uStorm;
varying vec3 vW;
void main() {
  vec3 p = position;
  float r = length(p.xz) / 750.0;
  p.xz *= mix(0.25, 1.0, r);
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  vW.y = waveHeight(vW.xz, uTime, uStorm);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const WATER_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
${WAVE_GLSL}
${SPINE_GLSL}
uniform float uTime, uStorm;
uniform vec3 uBird;
varying vec3 vW;
void main() {
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  float e = 0.35;
  float h0 = waveHeight(vW.xz, uTime, uStorm);
  vec3 n = vec3(
    h0 - waveHeight(vW.xz + vec2(e, 0.0), uTime, uStorm),
    e,
    h0 - waveHeight(vW.xz + vec2(0.0, e), uTime, uStorm)
  );
#if WATER_DETAIL_NORMAL == 1
  float k = 1.0 / (1.0 + dist * 0.012);
  vec2 q = vW.xz * 0.55;
  float a1 = fbm(q + uTime * 0.35);
  float a2 = fbm(q + vec2(0.35, 0.0) + uTime * 0.35);
  float a3 = fbm(q + vec2(0.0, 0.35) + uTime * 0.35);
  n = normalize(n + vec3(a1 - a2, 0.0, a1 - a3) * 0.55 * k);
#else
  n = normalize(n);
#endif
  float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  vec3 deep = vec3(0.006, 0.028, 0.038);
  vec3 sss = vec3(0.02, 0.13, 0.12) * smoothstep(0.1, 1.3, h0) * (0.4 + pow(max(dot(-V, uSunDir), 0.0), 3.0));
  vec3 c = mix(deep + sss, skyColor(R), fr);
  c += vec3(1.0, 0.5, 0.2) * pow(max(dot(R, uSunDir), 0.0), 260.0) * 3.0;
  float near = 1e9;
  for (int i = 0; i < SPINE_FOAM_SAMPLES; i++) {
    int idx = min(i * SPINE_FOAM_STEP, 127);
    vec4 s = texelFetch(uSpine, ivec2(idx, 0), 0);
    vec3 dl = s.xyz - vW;
    float d2 = length(vec3(dl.xz, dl.y)) - s.w;
    near = min(near, d2);
  }
  float fn = fbm(vW.xz * 0.9 - uTime * 0.5);
  float fo = smoothstep(6.5, 0.0, near + fn * 8.0 - 2.0) + 0.6 * smoothstep(0.55, 0.75, fn) * smoothstep(16.0, 3.0, near);
  c = mix(c, vec3(0.95, 0.72, 0.58), min(fo, 1.0) * 0.8);
  c += vec3(1.0, 0.22, 0.03) * 0.10 * exp(-max(near, 0.0) * 0.16);
  vec3 L = uBird - vW;
  float b = dot(L, L);
  c += vec3(1.0, 0.62, 0.25) * pow(max(dot(R, normalize(L)), 0.0), 30.0) * 9.0 / (1.0 + b * 0.02);
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

export class CalderaWater {
  private geometry: PlaneGeometry;
  private material: ShaderMaterial;
  private readonly mesh: Mesh;
  private detail: WaterDetailConfig;

  constructor(
    private readonly scene: Scene,
    private readonly shared: SharedUniforms,
    private readonly uBird: { value: Vector3 },
    private readonly spineTexture: DataTexture,
    detail: WaterDetailConfig,
  ) {
    this.detail = detail;
    this.geometry = new PlaneGeometry(1500, 1500, detail.gridSegments, detail.gridSegments).rotateX(-Math.PI / 2);
    this.material = this.buildMaterial(detail);
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  applyDetail(detail: WaterDetailConfig): void {
    if (this.detail.gridSegments !== detail.gridSegments) {
      const oldGeo = this.geometry;
      this.geometry = new PlaneGeometry(1500, 1500, detail.gridSegments, detail.gridSegments).rotateX(-Math.PI / 2);
      this.mesh.geometry = this.geometry;
      oldGeo.dispose();
    }
    const shaderChanged =
      this.detail.fbmOctaves !== detail.fbmOctaves
      || this.detail.spineFoamSamples !== detail.spineFoamSamples
      || this.detail.spineFoamStep !== detail.spineFoamStep
      || this.detail.detailNormal !== detail.detailNormal;
    if (shaderChanged) {
      const oldMat = this.material;
      this.material = this.buildMaterial(detail);
      this.mesh.material = this.material;
      oldMat.dispose();
    }
    this.detail = detail;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  private buildMaterial(detail: WaterDetailConfig): ShaderMaterial {
    return new ShaderMaterial({
      defines: {
        FBM_OCTAVES: detail.fbmOctaves,
        SPINE_FOAM_SAMPLES: detail.spineFoamSamples,
        SPINE_FOAM_STEP: detail.spineFoamStep,
        WATER_DETAIL_NORMAL: detail.detailNormal,
      },
      uniforms: {
        uTime: this.shared.uTime,
        uSunDir: this.shared.uSunDir,
        uStorm: this.shared.uStorm,
        uBird: this.uBird,
        uSpine: { value: this.spineTexture },
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
    });
  }
}
