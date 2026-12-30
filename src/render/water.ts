import { DataTexture, Matrix4, Mesh, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector3, Vector4 } from 'three';
import { WaterDetailConfig } from '../config/graphics';
import { ARCH, ISLAND, ROCKS } from '../config/world';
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
/** x = jarak ke tepi lempeng, y = acak per lempeng, z = jarak ke pusat */
vec3 plates(vec2 p) {
  vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0);
  float md = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); float h = hash(i + g);
    vec2 r = g + 0.5 + 0.42 * vec2(sin(h * 6.283), cos(h * 17.3)) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = h; }
  }
  float e = 9.0;
#if WATER_DETAIL_NORMAL == 1
  const int R = 2;
#else
  const int R = 1;
#endif
  for (int y = -R; y <= R; y++) for (int x = -R; x <= R; x++) {
    vec2 g = mg + vec2(float(x), float(y)); float h = hash(i + g);
    vec2 r = g + 0.5 + 0.42 * vec2(sin(h * 6.283), cos(h * 17.3)) - f;
    if (dot(mr - r, mr - r) > 1e-4) e = min(e, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(e, id, sqrt(md));
}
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
  vec2 inside = smoothstep(vec2(0.0), vec2(0.22), uv) * smoothstep(vec2(1.0), vec2(0.78), uv);
  inside *= smoothstep(1.0, 14.0, m.w);
  mirror = mix(mirror, texture2D(uMirror, clamp(uv, 0.002, 0.998)).rgb, inside.x * inside.y);
#endif

  float back = pow(max(dot(-V, normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
  float crest = smoothstep(0.1, 1.5 * uStorm, h0);
  vec3 deep = mix(vec3(0.004, 0.020, 0.027), vec3(0.010, 0.040, 0.044), gust);
  vec3 sss = vec3(0.022, 0.150, 0.128) * crest * (0.25 + 1.3 * back) + vec3(0.30, 0.15, 0.05) * crest * back * 0.35;
  deep *= mix(vec3(1.0), uAmbTint, 0.6);
  sss *= mix(uAmbTint, uSunTint, 0.5);
  // Danau lava: lempeng kerak dingin yang pecah, celah tipis menyala, dan kolam mendidih di beberapa tempat.
  vec3 ember = vec3(0.0);
  float crust = 0.0, molten = 0.0;
  if (uMagma > 0.001) {
    vec2 q = P * 0.030 + vec2(uTime * 0.010, -uTime * 0.006);
    q += (vec2(noise(q * 2.3), noise(q * 2.3 + 17.0)) - 0.5) * 0.55 + (vec2(noise(q * 7.1), noise(q * 7.1 + 5.0)) - 0.5) * 0.13;
    vec3 big = plates(q);
#if WATER_DETAIL_NORMAL == 1
    vec3 fineP = plates(q * 2.9 + 4.0);
#else
    vec3 fineP = vec3(1.0);
#endif
    float act = noise(P * 0.0085 + vec2(uTime * 0.012, 3.0)) * 0.65 + noise(P * 0.021 - uTime * 0.010) * 0.35;
    float faraway = smoothstep(60.0, 420.0, dist);
    float pool = smoothstep(0.68, 0.80, act) * (1.0 - 0.45 * faraway);
    float open = mix(0.018, 0.10, smoothstep(0.38, 0.66, act));
    open += dist * 0.00010;
    float seam = smoothstep(open, open * 0.22, big.x) * (1.0 - 0.55 * faraway);
    float hair = smoothstep(0.050, 0.008, fineP.x) * smoothstep(0.34, 0.60, act) * 0.55 * (1.0 - smoothstep(40.0, 130.0, dist));
    float skin = mix(noise(P * 0.35 + big.y * 40.0) * 0.55 + noise(P * 1.1 + big.y * 9.0) * 0.45, 0.5, smoothstep(30.0, 200.0, dist));
    float boil = noise(P * 0.13 + uTime * vec2(0.22, -0.17)) * 0.55 + noise(P * 0.37 - uTime * vec2(0.31, 0.12)) * 0.45;
    molten = max(max(seam, hair), pool * smoothstep(0.40, 0.68, boil + pool * 0.18));
    float temp = clamp(molten * (0.55 + 0.75 * boil) + pool * 0.18, 0.0, 1.25);
    ember = (vec3(1.9, 0.115, 0.006) * smoothstep(0.03, 0.55, temp) + vec3(5.4, 1.75, 0.16) * smoothstep(0.42, 1.05, temp)) * uMagma;
    // Panas merembes ke tepi lempeng
    ember += vec3(0.30, 0.022, 0.002) * exp(-big.x * 13.0) * smoothstep(0.30, 0.62, act) * uMagma;
    crust = uMagma * (1.0 - clamp(molten * 1.6, 0.0, 1.0)) * (1.0 - hole);
    vec3 basalt = mix(vec3(0.014, 0.014, 0.015), vec3(0.052, 0.049, 0.047), skin) * (0.65 + 0.7 * big.y);
    vec3 cn = normalize(vec3(slope.x * 0.8 + (skin - 0.5) * 0.55 + (0.5 - big.z) * 0.35, 1.0, slope.y * 0.8 + (noise(P * 0.9 + 9.0) - 0.5) * 0.55 * near));
    vec3 cl = basalt * (uAmbTint * vec3(0.42, 0.52, 0.80) * (0.5 + 0.5 * cn.y) * 1.5 + uSunTint * vec3(5.0, 2.4, 1.1) * max(dot(cn, uSunDir), 0.0));
    cl += uAmbTint * vec3(0.07, 0.08, 0.10) * pow(max(dot(reflect(-V, cn), normalize(vec3(-0.3, 0.6, 0.5))), 0.0), 9.0) * (0.3 + skin);
    deep = mix(deep + sss, cl, crust);
    sss *= 1.0 - crust;
    fr *= 1.0 - 0.93 * max(crust, molten * uMagma);
  }
  vec3 c = mix((deep + sss) * (1.0 - hole * 0.85) + ember, mirror, fr);

  // Kilau matahari pecah menjadi butiran karena riak halus.
  vec3 H = normalize(V + uSunDir);
  float sp = pow(max(dot(n, H), 0.0), 900.0) * 26.0 + pow(max(dot(n, H), 0.0), 140.0) * 1.5;
  c += uSunTint * vec3(1.0, 0.56, 0.26) * sp * (0.4 + fr) * (1.0 - crust);

  // Buih: jaring di puncak ombak dan di sekitar naga.
  float web = texture2D(uRipple, P * 0.085 + uTime * vec2(0.012, 0.018)).b;
  float web2 = texture2D(uRipple, P * 0.27 - uTime * vec2(0.02, 0.011)).b;
  float cap = smoothstep(0.62, 1.0, h0 / (1.02 * uStorm)) * smoothstep(0.9, 1.6, uStorm) * 0.8;
  float amount = clamp(foam + cap * (1.0 - uMagma), 0.0, 1.35);
  float lace = web * 0.62 + web2 * 0.42 + r2.a * 0.22;
  float f = smoothstep(1.02 - amount * 0.80, 1.55 - amount * 0.62, lace + amount * 0.24);
  f = max(f, clamp(foam - 0.75, 0.0, 1.0) * 0.55) * (0.55 + 0.45 * web2);
  vec3 foamCol = (uAmbTint * vec3(0.36, 0.40, 0.48) + uMagma * vec3(0.55, 0.12, 0.03) + uSunTint * vec3(1.15, 0.62, 0.34) * (0.35 + 0.65 * max(uSunDir.y * 3.0, 0.0))) * (0.6 + 0.4 * web2) + uFlash * 0.5;
  vec3 stir = mix(foamCol, vec3(4.2, 0.95, 0.08) * (0.35 + web2), uMagma);
  c = mix(c, stir, clamp(f, 0.0, 1.0) * 0.82);
  c += vec3(0.75, 0.13, 0.015) * wet * 0.07;

  vec3 L = uBird - vW; float b = dot(L, L);
  c += vec3(1.0, 0.62, 0.25) * pow(max(dot(normalize(R), normalize(L)), 0.0), 40.0) * 2.4 / (1.0 + b * 0.02);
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
  private readonly rocks = [...ROCKS.map(([x, z, r]) => new Vector3(x, z, r * 0.92)), ...[ARCH[0]!, ARCH[ARCH.length - 1]!].map(([x, , z, r]) => new Vector3(x, z, r * 0.95)), new Vector3(ISLAND.x, ISLAND.z, 0)];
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
