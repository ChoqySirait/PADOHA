import { ATMOSPHERE_GLSL } from './atmosphere';

/** Pencahayaan kulit: matahari lebar, kilap basah GGX, pantulan langit, dan bara dari celah. */
export const SKIN_LIGHT_GLSL = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform float uTime, uHeat;
uniform vec3 uBird;
uniform vec4 uFire[4];
float ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
vec3 lightSkin(vec3 al, vec3 n, vec3 ng, vec3 w, float rough, float ao, float wet) {
  vec3 v = normalize(cameraPosition - w);
  vec3 l = uSunDir, h = normalize(v + l);
  vec3 sun = uSunTint * vec3(5.2, 2.35, 1.0);
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.02);
  float wrap = max((dot(ng, l) + 0.35) / 1.35, 0.0);
  vec3 sky = uAmbTint * mix(vec3(0.16, 0.12, 0.11), vec3(0.34, 0.42, 0.62), 0.5 + 0.5 * n.y) + vec3(2.4, 0.46, 0.07) * uMagma * (0.62 - 0.38 * n.y) * exp(-max(w.y, 0.0) * 0.05);
  vec3 c = al * (sky * ao + sun * (nl * 0.75 + wrap * 0.12));
  float rg = mix(rough, 0.16, wet);
  float f0 = mix(0.035, 0.06, wet);
  float fr = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
  c += sun * ggx(max(dot(n, h), 0.0), rg * rg + 0.02) * nl * 0.055 * ao;
  vec3 r = reflect(-v, n);
  vec3 env = skyColor(normalize(vec3(r.x, abs(r.y) + 0.02, r.z)));
  if (r.y < 0.0) env *= vec3(0.35, 0.45, 0.5);
  c += env * fr * (0.35 + 0.95 * wet) * ao * (1.0 - rg * 0.6);
  // Tepi menyala saat membelakangi matahari
  c += sun * al * pow(1.0 - nv, 3.0) * pow(max(dot(-v, l), 0.0), 2.0) * 1.6;
  vec3 b = uBird - w; float bd = dot(b, b);
  c += al * vec3(9.0, 5.2, 2.0) * max(dot(n, normalize(b)), 0.0) / (1.0 + bd * 0.09);
  for (int i = 0; i < 4; i++) {
    vec3 f = uFire[i].xyz - w; float fd = dot(f, f);
    c += al * vec3(24.0, 7.6, 1.5) * uFire[i].w * (max(dot(n, normalize(f)), 0.0) + 0.12) / (4.0 + fd * 0.16);
  }
  c += al * vec3(1.2, 1.35, 1.9) * uFlash * (0.4 + 0.6 * max(n.y, 0.0)) * 2.4;
  return c;
}`;

export const BODY_FRAG = /* glsl */ `
${SKIN_LIGHT_GLSL}
uniform vec4 uKnots[3];
varying vec3 vW, vN, vT;
varying vec2 vUv2;
varying float vSpike;
// Tinggi sisik bersusun: melengkung ke ekor, tepinya menindih baris berikutnya.
float scaleH(vec2 q, out float gap) {
  float row = floor(q.x);
  q.y += mod(row, 2.0) * 0.5;
  vec2 f = fract(q);
  float y = abs(f.y - 0.5) * 2.0;
  float tip = 1.0 - y * y * 0.62;
  float inside = smoothstep(0.0, 0.16, tip - f.x);
  gap = 1.0 - inside * smoothstep(0.0, 0.10, f.x + 0.06);
  float ridge = 1.0 - smoothstep(0.0, 0.14, y);
  return (0.35 + 0.65 * f.x) * (1.0 - y * y * 0.55) * inside + ridge * 0.16 * inside;
}
void main() {
  if (uClip > 0.5 && vW.y < -0.2) discard;
  vec3 ng = normalize(vN);
  vec3 n = ng;
  vec3 T = normalize(vT), B = cross(T, ng);
  float belly = (1.0 - step(0.5, vSpike)) * smoothstep(0.205, 0.165, abs(vUv2.y - 0.5));
  float gap = 0.0, h = 0.6, ao = 1.0, k = 1.0 / (1.0 + distance(cameraPosition, vW) * 0.006);
  vec2 q = vec2(vUv2.x * 205.0, vUv2.y * 24.0);
  float micro = noise(vec2(vUv2.x * 2600.0, vUv2.y * 190.0));
  float patch_ = fbm(vec2(vUv2.x * 46.0, vUv2.y * 6.0));
  if (vSpike < 0.5) {
    float g2; vec2 e = vec2(0.045, 0.0);
    h = scaleH(q, gap);
    float hx = scaleH(q + e.xy, g2) - h, hy = scaleH(q + e.yx, g2) - h;
    float p = fract(vUv2.x * 118.0);
    float plate = smoothstep(0.0, 0.12, p) * smoothstep(1.0, 0.8, p);
    float px = (smoothstep(0.0, 0.12, p + 0.02) * smoothstep(1.0, 0.8, p + 0.02) - plate) * 1.3;
    hx = mix(hx, px, belly); hy *= 1.0 - belly; gap = mix(gap, 1.0 - plate, belly);
    n = normalize(ng - (T * hx + B * hy) * 3.1 * k + (micro - 0.5) * 0.16 * k);
    ao = mix(1.0, 0.28, gap) * mix(0.75, 1.0, h);
  }
  vec3 back = mix(vec3(0.020, 0.030, 0.030), vec3(0.060, 0.072, 0.052), patch_);
  vec3 flank = mix(vec3(0.075, 0.072, 0.045), vec3(0.15, 0.098, 0.05), patch_);
  float side = smoothstep(0.16, 0.36, abs(fract(vUv2.y + 0.5) - 0.5));
  vec3 al = mix(back, flank, side * 0.85);
  al = mix(al, mix(vec3(0.26, 0.19, 0.115), vec3(0.17, 0.11, 0.07), patch_), belly);
  al *= 0.62 + 0.55 * h + 0.25 * micro;
  if (vSpike > 0.5) al = mix(vec3(0.028, 0.03, 0.03), vec3(0.28, 0.215, 0.14), smoothstep(0.35, 1.0, vUv2.y)) * (0.7 + 0.5 * micro);
  float under = 0.5 + 0.5 * ng.y;
  ao *= 0.42 + 0.58 * under;
  float wet = clamp(smoothstep(9.0, 0.0, vW.y) * 0.8 + 0.28 + 0.35 * (patch_ - 0.5), 0.0, 1.0);
  vec3 c = lightSkin(al, n, ng, vW, 0.46, ao, wet);
  // Bara hanya mengintip dari retakan yang merambat, bukan dari semua celah.
  float vein = fbm(vec2(vUv2.x * 72.0 - uTime * 0.05, vUv2.y * 7.0));
  float crack = smoothstep(0.56, 0.74, vein) * (1.0 - belly * 0.55) * (1.0 - step(0.5, vSpike));
  float pulse = 0.55 + 0.45 * sin(vUv2.x * 38.0 + uTime * 1.9);
  float cold = 0.0;
  for (int i = 0; i < 3; i++) cold = max(cold, uKnots[i].w * smoothstep(0.13, 0.05, abs(vUv2.x - uKnots[i].x)));
  float heat = gap * crack * pulse * uHeat * (1.0 - cold);
  c += vec3(6.5, 1.25, 0.14) * heat + vec3(0.42, 0.06, 0.008) * crack * (1.0 - cold) * uHeat * 0.35;
  c = mix(c, c * vec3(0.72, 0.76, 0.82) + 0.012, cold * 0.7);
  c = mix(c, c * vec3(0.4, 0.5, 0.52), smoothstep(1.2, -1.5, vW.y));
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;

export const HEAD_VERT = /* glsl */ `
attribute float aBone;
varying vec3 vW, vN, vL, vM;
varying float vBone;
void main() {
  vM = normal;
  vL = position; vBone = aBone;
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

export const HEAD_FRAG = /* glsl */ `
${SKIN_LIGHT_GLSL}
uniform float uCharge;
varying vec3 vW, vN, vL, vM;
varying float vBone;
// Sisik sel acak yang mengecil ke arah moncong.
vec3 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); float hs = hash(i + g);
    vec2 r = g + vec2(hs, fract(hs * 17.3)) * 0.7 + 0.15 - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hs; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d2) - sqrt(d1), id, sqrt(d1));
}
void main() {
  if (uClip > 0.5 && vW.y < -0.2) discard;
  vec3 ng = normalize(vN);
  float dens = mix(1.25, 2.3, smoothstep(0.0, -7.0, vL.z));
  vec2 p = vec2(vL.z, atan(vL.x, vL.y + 0.4) * 2.2) * dens;
  if (abs(normalize(vM).z) > 0.8) p = vL.xy * dens;
  vec3 cl = cells(p);
  float soft = 1.0 / (1.0 + distance(cameraPosition, vW) * 0.02);
  float edge = mix(0.8, smoothstep(0.0, 0.3, cl.x), 0.35 + 0.65 * soft);
  float bump = edge * (0.8 + 0.2 * cl.y);
  float fine = noise(vL.xz * 9.0 + vL.y * 7.0);
  vec3 dpx = dFdx(vW), dpy = dFdy(vW); float hx = dFdx(bump), hy = dFdy(bump);
  vec3 r1 = cross(dpy, ng), r2 = cross(ng, dpx); float det = dot(dpx, r1);
  vec3 grad = (r1 * hx + r2 * hy) * sign(det);
  vec3 n = normalize(abs(det) * ng - grad * 0.10 * soft * (1.0 - vBone));
  n = normalize(n + (fine - 0.5) * 0.12);
  float top = smoothstep(-0.8, 1.8, vL.y);
  vec3 al = mix(vec3(0.15, 0.105, 0.06), vec3(0.038, 0.046, 0.04), top) * (0.6 + 0.55 * cl.y) * mix(0.35, 1.0, edge);
  float grain = 0.75 + 0.35 * noise(vec2(atan(vL.x, vL.y) * 9.0, vL.z * 1.3 + vL.y * 2.0));
  al = mix(al, vec3(0.42, 0.34, 0.235) * grain, vBone);
  float ao = mix(mix(0.45, 1.0, edge), 1.0, vBone) * (0.5 + 0.5 * (0.5 + 0.5 * ng.y));
  vec3 c = lightSkin(al, n, ng, vW, mix(0.42, 0.34, vBone), ao, 0.42);
  // Cahaya tenggorokan menerangi bagian dalam rahang
  vec3 m = vec3(0.0, -0.8, -2.8) - vL; float md = dot(m, m);
  c += (al + 0.03) * vec3(13.0, 3.1, 0.45) * uCharge * max(dot(normalize(m), normalize(vec3(-sign(vL.x) * 0.2, -0.6, 0.0) + m)), 0.0) / (1.5 + md * 0.8) * smoothstep(0.6, -0.9, vL.y);
  float crack = smoothstep(0.55, 0.72, fbm(vL.zy * 0.6 + 3.0)) * (1.0 - edge) * smoothstep(-3.0, 2.0, vL.z) * (1.0 - vBone);
  c += vec3(6.0, 1.1, 0.12) * crack * uHeat * (0.6 + 0.4 * sin(uTime * 2.0 + vL.z));
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;
