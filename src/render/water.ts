import { DataTexture, Matrix4, Mesh, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector3, Vector4 } from 'three';
import { WaterDetailConfig } from '../config/graphics';
import { ISLAND, ROCKS } from '../config/world';
import { WAVE_GLSL } from '../game/waves';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';

/** Dinding air gempa dan corong pusaran, dipakai vertex dan fragment. */
const SURGE_GLSL = /* glsl */ `
uniform vec4 uQuake, uVortex;
float surge(vec2 p) {
  float h = 0.0;
  if (uQuake.w > 0.001) {
    float d = distance(p, uQuake.xy) - uQuake.z;
    h += uQuake.w * (6.2 * exp(-d * d * 0.055) - 1.6 * exp(-(d + 9.0) * (d + 9.0) * 0.03));
  }
  if (uVortex.z > 0.001) {
    float d = distance(p, uVortex.xy);
    h -= uVortex.z * (11.0 * exp(-d * d * 0.0042) + 1.6 * exp(-d * d * 0.0006));
  }
  return h;
}`;

const WATER_VERT = /* glsl */ `
${WAVE_GLSL}
${SURGE_GLSL}
uniform float uTime, uStorm;
varying vec3 vW;
void main() {
  // Jaring rapat di dekat kamera dan renggang di kejauhan, mengikuti kamera.
  vec3 p = position;
  float r = length(p.xz) / 750.0;
  p.xz *= mix(0.06, 1.35, clamp(r, 0.0, 1.0) * clamp(r, 0.0, 1.0) * 0.6 + clamp(r, 0.0, 1.0) * 0.4);
  vW = p + vec3(cameraPosition.x, 0.0, cameraPosition.z);
  float far = smoothstep(900.0, 250.0, length(p.xz));
  vW.y = waveHeight(vW.xz, uTime, uStorm) * far + surge(vW.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const WATER_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
${WAVE_GLSL}
${SURGE_GLSL}
uniform vec3 uRocks[ROCK_COUNT];
uniform sampler2D uRipple, uMirror;
uniform mat4 uMirrorMat;
uniform float uTime, uStorm;
uniform vec3 uBird;
uniform vec4 uCross[8];
uniform vec4 uFire[4];
varying vec3 vW;
void main() {
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  float near = 1.0 / (1.0 + dist * 0.010);
  float e = 0.25 + dist * 0.004;
  float h0 = waveHeight(vW.xz, uTime, uStorm);
  vec2 big = vec2(h0 - waveHeight(vW.xz + vec2(e, 0.0), uTime, uStorm), h0 - waveHeight(vW.xz + vec2(0.0, e), uTime, uStorm)) / e;
  vec2 P = vW.xz;
  float s0 = surge(P);
  big += vec2(s0 - surge(P + vec2(0.6, 0.0)), s0 - surge(P + vec2(0.0, 0.6))) / 0.6;
  vec4 r1 = texture2D(uRipple, P * 0.021 + uTime * vec2(0.013, 0.009));
  vec4 r2 = texture2D(uRipple, P * 0.067 * mat2(0.8, 0.6, -0.6, 0.8) + uTime * vec2(-0.021, 0.026));
#if WATER_DETAIL_NORMAL == 1
  vec4 r3 = texture2D(uRipple, P * 0.23 * mat2(0.3, 0.95, -0.95, 0.3) + uTime * vec2(0.055, -0.035));
#else
  vec4 r3 = vec4(0.5);
#endif
  float gust = smoothstep(0.35, 0.75, texture2D(uRipple, P * 0.0032 + uTime * vec2(0.006, 0.003)).a);
  vec2 fine = ((r1.rg - 0.5) * 0.55 + (r2.rg - 0.5) * 0.75 + (r3.rg - 0.5) * 0.6 * near) * mix(0.55, 1.25, gust) * (0.75 + 0.35 * uStorm);
  vec2 slope = big + fine * (0.35 + 0.65 * near);

  // Riak melingkar dari badan naga yang menembus permukaan.
  float foam = 0.0, wet = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 k = uCross[i];
    if (k.w < 0.01) continue;
    vec2 d = P - k.xy; float l = length(d);
    float edge = l - k.z * 1.05;
    float ring = sin(l * 1.7 - uTime * 6.5) * exp(-max(edge, 0.0) * 0.11) * 0.32 * k.w;
    slope += d / max(l, 0.1) * ring;
    foam += k.w * (smoothstep(3.6, 0.0, edge) + 0.75 * smoothstep(15.0, 2.0, edge) * (0.5 + 0.5 * sin(l * 0.8 - uTime * 3.2)));
    wet += k.w * exp(-max(edge, 0.0) * 0.22);
  }
  for (int i = 0; i < ROCK_COUNT; i++) {
    float edge = distance(P, uRocks[i].xy) - uRocks[i].z;
    foam += smoothstep(4.5, 0.0, edge + sin(uTime * 0.9 + P.x * 0.21) * 1.1) * step(0.5, uRocks[i].z) * 0.85;
  }
  // Puncak gelombang gempa berbuih, pusaran beralur spiral.
  if (uQuake.w > 0.001) {
    float d = distance(P, uQuake.xy) - uQuake.z;
    foam += uQuake.w * (1.25 * exp(-(d - 1.5) * (d - 1.5) * 0.09) + 0.55 * smoothstep(-26.0, 0.0, d) * step(d, 0.0));
  }
  float hole = 0.0;
  if (uVortex.z > 0.001) {
    vec2 d = P - uVortex.xy; float l = length(d) + 0.01;
    float arm = sin(atan(d.y, d.x) * 3.0 + log(l) * 6.5 - uTime * 4.2);
    float zone = smoothstep(66.0, 26.0, l) * uVortex.z;
    foam += zone * smoothstep(0.25, 0.95, arm) * (0.75 + 0.5 * smoothstep(40.0, 10.0, l)) + uVortex.z * 0.9 * smoothstep(7.0, 0.0, abs(l - 13.0));
    slope += vec2(-d.y, d.x) / l * arm * zone * 0.35;
    hole = uVortex.z * smoothstep(17.0, 3.0, l);
  }
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float nv = max(dot(n, V), 0.0);
  float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  fr = mix(fr, min(fr, 0.62), smoothstep(0.0, 300.0, dist) * 0.5);

  vec3 R = reflect(-V, n);
  R.y = abs(R.y) + 0.015;
  vec3 mirror = skyColor(normalize(R));
#if WATER_REFLECTION == 1
  vec4 m = uMirrorMat * vec4(vW.x, 0.0, vW.z, 1.0);
  vec2 uv = m.xy / m.w + slope * vec2(0.085, 0.16) * (0.45 + 0.55 * near);
  vec2 inside = smoothstep(vec2(-0.02), vec2(0.14), uv) * smoothstep(vec2(1.02), vec2(0.86), uv);
  mirror = mix(mirror, texture2D(uMirror, clamp(uv, 0.002, 0.998)).rgb, inside.x * inside.y);
#endif

  float back = pow(max(dot(-V, normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
  float crest = smoothstep(0.1, 1.5 * uStorm, h0);
  vec3 deep = mix(vec3(0.004, 0.020, 0.027), vec3(0.010, 0.040, 0.044), gust);
  vec3 sss = vec3(0.022, 0.150, 0.128) * crest * (0.25 + 1.3 * back) + vec3(0.30, 0.15, 0.05) * crest * back * 0.35;
  deep *= mix(vec3(1.0), uAmbTint, 0.6);
  sss *= mix(uAmbTint, uSunTint, 0.5);
  // Magma: jaring retakan di dasar, dibiaskan ombak dan memudar pada sudut landai.
  vec3 ember = vec3(0.0);
  if (uMagma > 0.001) {
    vec2 q = (P - V.xz / max(V.y, 0.16) * 5.0 + slope * 5.0) * 0.020;
    vec2 wq = q + 0.42 * vec2(noise(q * 1.7), noise(q * 1.7 + 9.1));
    float a = abs(noise(wq * 1.9) - 0.5), b2 = abs(noise(wq * 4.3 + 4.7) - 0.5);
    float crack = smoothstep(0.050, 0.0, a) + 0.55 * smoothstep(0.045, 0.0, b2) * smoothstep(0.22, 0.03, a);
    float wide = smoothstep(0.26, 0.0, a);
    float beat = 0.72 + 0.28 * sin(uTime * 1.3 + noise(q * 0.8) * 9.0);
    ember = (vec3(5.2, 1.05, 0.11) * crack + vec3(0.62, 0.085, 0.010) * wide) * beat * uMagma;
  }
  vec3 c = mix((deep + sss) * (1.0 - hole * 0.85) + ember, mirror, fr);

  // Kilau matahari pecah menjadi butiran karena riak halus.
  vec3 H = normalize(V + uSunDir);
  float sp = pow(max(dot(n, H), 0.0), 900.0) * 26.0 + pow(max(dot(n, H), 0.0), 140.0) * 1.5;
  c += uSunTint * vec3(1.0, 0.56, 0.26) * sp * (0.4 + fr);

  // Buih: jaring di puncak ombak dan di sekitar naga.
  float web = texture2D(uRipple, P * 0.085 + uTime * vec2(0.012, 0.018)).b;
  float web2 = texture2D(uRipple, P * 0.27 - uTime * vec2(0.02, 0.011)).b;
  float cap = smoothstep(0.62, 1.0, h0 / (1.02 * uStorm)) * smoothstep(0.9, 1.6, uStorm) * 0.8;
  float amount = clamp(foam + cap, 0.0, 1.35);
  float lace = web * 0.62 + web2 * 0.42 + r2.a * 0.22;
  float f = smoothstep(1.02 - amount * 0.80, 1.55 - amount * 0.62, lace + amount * 0.24);
  f = max(f, clamp(foam - 0.75, 0.0, 1.0) * 0.55) * (0.55 + 0.45 * web2);
  vec3 foamCol = (uAmbTint * vec3(0.36, 0.40, 0.48) + uMagma * vec3(0.55, 0.12, 0.03) + uSunTint * vec3(1.15, 0.62, 0.34) * (0.35 + 0.65 * max(uSunDir.y * 3.0, 0.0))) * (0.6 + 0.4 * web2) + uFlash * 0.5;
  c = mix(c, foamCol, clamp(f, 0.0, 1.0) * 0.82);
  c += vec3(0.75, 0.13, 0.015) * wet * 0.07;

  vec3 L = uBird - vW; float b = dot(L, L);
  c += vec3(1.0, 0.62, 0.25) * pow(max(dot(normalize(R), normalize(L)), 0.0), 40.0) * 7.0 / (1.0 + b * 0.02);
  for (int i = 0; i < 4; i++) {
    vec3 F = uFire[i].xyz - vW; float d2 = dot(F, F);
    c += vec3(1.0, 0.34, 0.07) * uFire[i].w * (pow(max(dot(normalize(R), normalize(F)), 0.0), 18.0) * 16.0 + 3.0 * foam * 0.2) / (3.0 + d2 * 0.03);
  }
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

export interface WaterInputs {
  readonly ripple: DataTexture;
  readonly mirror: Texture;
  readonly mirrorMatrix: Matrix4;
  readonly uBird: { value: Vector3 };
  readonly uFire: { value: Vector4[] };
  readonly crossings: Vector4[];
}

export class CalderaWater {
  readonly mesh: Mesh;
  /** Lingkar buih batu karang; entri terakhir untuk pulau. */
  private readonly rocks = [...ROCKS.map(([x, z, r]) => new Vector3(x, z, r * 0.92)), new Vector3(ISLAND.x, ISLAND.z, 0)];
  private geometry: PlaneGeometry;
  private material: ShaderMaterial;

  constructor(
    private readonly scene: Scene,
    private readonly shared: SharedUniforms,
    private readonly inputs: WaterInputs,
    private detail: WaterDetailConfig,
    private reflections: boolean,
  ) {
    this.geometry = this.buildGeometry(detail.gridSegments);
    this.material = this.buildMaterial();
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  setIslandRadius(r: number): void {
    this.rocks[this.rocks.length - 1]!.z = r;
  }

  applyDetail(detail: WaterDetailConfig, reflections: boolean): void {
    if (this.detail.gridSegments !== detail.gridSegments) {
      this.geometry.dispose();
      this.geometry = this.buildGeometry(detail.gridSegments);
      this.mesh.geometry = this.geometry;
    }
    const changed = this.detail.fbmOctaves !== detail.fbmOctaves
      || this.detail.detailNormal !== detail.detailNormal
      || this.reflections !== reflections;
    this.detail = detail;
    this.reflections = reflections;
    if (changed) {
      this.material.dispose();
      this.material = this.buildMaterial();
      this.mesh.material = this.material;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  private buildGeometry(segments: number): PlaneGeometry {
    return new PlaneGeometry(1500, 1500, segments, segments).rotateX(-Math.PI / 2);
  }

  private buildMaterial(): ShaderMaterial {
    const i = this.inputs;
    return new ShaderMaterial({
      defines: {
        FBM_OCTAVES: this.detail.fbmOctaves,
        WATER_DETAIL_NORMAL: this.detail.detailNormal,
        WATER_REFLECTION: this.reflections ? 1 : 0,
        ROCK_COUNT: this.rocks.length,
      },
      uniforms: {
        ...this.shared,
        uRipple: { value: i.ripple },
        uMirror: { value: i.mirror },
        uMirrorMat: { value: i.mirrorMatrix },
        uCross: { value: i.crossings },
        uRocks: { value: this.rocks },
        uBird: i.uBird,
        uFire: i.uFire,
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
    });
  }
}
