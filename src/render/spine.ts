import { DRAGON } from '../config/tuning';

export const SPINE_SEGMENTS = DRAGON.segments;

export const SPINE_GLSL = /* glsl */ `
uniform sampler2D uSpine;
const float SN = ${SPINE_SEGMENTS}.0;
vec4 sp(float u, float row) {
  float x = clamp(u, 0.0, 1.0) * (SN - 1.0);
  float i = floor(x);
  vec4 a = texelFetch(uSpine, ivec2(int(i), int(row)), 0);
  vec4 b = texelFetch(uSpine, ivec2(int(min(i + 1.0, SN - 1.0)), int(row)), 0);
  return mix(a, b, x - i);
}
void frame(float u, out vec3 c, out vec3 t, out vec3 n, out vec3 b, out float r) {
  vec4 p = sp(u, 0.0);
  c = p.xyz;
  r = p.w;
  t = normalize(sp(u + 0.008, 0.0).xyz - sp(u - 0.008, 0.0).xyz);
  n = sp(u, 1.0).xyz;
  n = normalize(n - t * dot(n, t));
  b = cross(t, n);
}`;
