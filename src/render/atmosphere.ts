import { Vector3 } from 'three';

export interface SharedUniforms {
  readonly uTime: { value: number };
  readonly uSunDir: { value: Vector3 };
  readonly uStorm: { value: number };
  /** 1 saat merender pantulan: buang semua yang di bawah air. */
  readonly uClip: { value: number };
  /** Kilat, 0..1 */
  readonly uFlash: { value: number };
}

/** Langit dan kabut memakai fungsi yang sama supaya horizon menyatu. */
export const ATMOSPHERE_GLSL = /* glsl */ `
#ifndef FBM_OCTAVES
#define FBM_OCTAVES 5
#endif
uniform vec3 uSunDir;
uniform float uClip, uFlash;
vec3 skyColor(vec3 d) {
  float y = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  vec3 zenith = vec3(0.018, 0.035, 0.075);
  vec3 mid = vec3(0.10, 0.115, 0.17);
  vec3 horizon = vec3(0.62, 0.27, 0.13);
  float toward = pow(max(dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz)), 0.0), 2.0);
  vec3 hz = mix(vec3(0.13, 0.125, 0.165), horizon, toward);
  vec3 c = mix(hz, mid, smoothstep(0.0, 0.22, y));
  c = mix(c, zenith, smoothstep(0.15, 0.75, y));
  c += vec3(1.0, 0.52, 0.22) * (pow(s, 12.0) * 0.35 + pow(s, 160.0) * 0.9);
  c += vec3(0.55, 0.62, 0.85) * uFlash * (0.35 + 0.65 * smoothstep(0.7, 0.0, y));
  return c;
}
vec3 applyFog(vec3 col, vec3 world, vec3 cam) {
  vec3 v = world - cam;
  float dist = length(v);
  float f = 1.0 - exp(-pow(dist * 0.0017, 1.35));
  vec3 d = normalize(v); d.y = abs(d.y) * 0.35 + 0.01;
  return mix(col, skyColor(normalize(d)), f);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < FBM_OCTAVES; i++) {
    s += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return s;
}
`;
