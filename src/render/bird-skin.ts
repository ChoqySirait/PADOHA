import { ATMOSPHERE_GLSL } from './atmosphere';

/**
 * Rangka sayap dua ruas (lengan dan tangan). uWingL/uWingR: x = sudut lengan, y = sudut tangan,
 * z = lipatan 0..1, w = kecepatan kepak yang melenturkan ujung bulu.
 */
export const BIRD_VERT = /* glsl */ `
attribute vec4 aRoot, aFea, aAng;
uniform vec4 uWingL, uWingR;
uniform float uTail, uTailTwist, uTime, uSpeed;
varying vec3 vW, vN, vL;
varying vec4 vF;   // t, melintang, baris, benih
varying vec2 vP;   // bagian, u
const float ARM = 0.60, HAND = 0.58;
void main() {
  float part = aRoot.z, u = aRoot.x, side = aRoot.y;
  vec3 p = position, n = normal;
  float t = aFea.x, w = aFea.y, len = aFea.z, wid = aFea.w;
  if (part > 0.5 && part < 1.5) {
    vec4 k = side < 0.0 ? uWingL : uWingR;
    float F = k.z;
    float a1 = mix(0.30, 0.95, F), a2 = mix(-0.16, -1.18, F);
    vec3 sA = vec3(cos(k.x), sin(k.x), 0.0), sB = vec3(cos(k.y), sin(k.y), 0.0);
    vec3 shoulder = vec3(0.115, 0.085, -0.30);
    vec3 wrist = shoulder + (sA * cos(a1) - vec3(0.0, 0.0, sin(a1))) * ARM;
    vec3 P = u < 0.5 ? mix(shoulder, wrist, u * 2.0) : wrist + (sB * cos(a2) - vec3(0.0, 0.0, sin(a2))) * HAND * (u - 0.5) * 2.0;
    float phi = mix(k.x, k.y, smoothstep(0.30, 0.72, u));
    vec3 span = vec3(cos(phi), sin(phi), 0.0), up = vec3(-sin(phi), cos(phi), 0.0);
    float th = mix(aAng.x, aAng.y, F) + (aAng.w - 0.5) * 0.035;
    vec3 dir = span * cos(th) + vec3(0.0, 0.0, 1.0) * sin(th);
    vec3 acr = cross(up, dir);
    float flight = step(abs(aRoot.w), 0.5);
    // Ujung bulu tertinggal dari gerak sayap, dan bergetar halus oleh angin.
    float lag = -k.w * 0.115 * (0.25 + u) - 0.05 + 0.10 * smoothstep(0.6, 1.0, u) * (1.0 - F);
    float quiver = sin(uTime * 31.0 + aAng.w * 40.0 + u * 9.0) * 0.012 * uSpeed;
    float bend = (lag + quiver) * t * t * len * mix(0.35, 1.0, flight);
    float shape = mix(0.42, 1.0, smoothstep(0.0, 0.28, t)) * sqrt(max(0.0, 1.0 - pow(t, mix(5.0, 2.6 + 3.0 * (1.0 - u), flight))));
    float dome = 0.055 * (1.0 - smoothstep(0.0, 1.0, u)) * (1.0 - t * 0.7) * step(0.5, aRoot.w);
    p = P + dir * len * t + acr * w * wid * shape + up * (aAng.z + bend + dome - w * w * wid * 0.20);
    n = normalize(up + acr * w * 0.42 - dir * (lag * t * 1.6));
    p.x *= side; n.x *= side;
  } else if (part > 1.5) {
    float open = mix(aAng.y, aAng.x, uTail);
    vec3 dir = normalize(vec3(sin(open), -0.10, cos(open)));
    vec3 acr = vec3(cos(open), 0.0, -sin(open));
    float shape = mix(0.5, 1.0, smoothstep(0.0, 0.25, t)) * sqrt(max(0.0, 1.0 - pow(t, u > 0.95 && aRoot.w < 0.5 ? 1.9 : 6.0)));
    float wave = sin(uTime * 9.0 - t * 4.0 + side) * 0.05 * t * t * len * uSpeed;
    p = vec3(u * 0.05, 0.035 - u * 0.012 + aAng.z, 0.52) + dir * len * t + acr * w * wid * shape;
    p.y += wave - u * u * 0.05 * t;
    p.x *= side;
    float c = cos(uTailTwist), s = sin(uTailTwist);
    p.xy = mat2(c, s, -s, c) * p.xy;
    n = normalize(vec3(acr.x * w * 0.4 * side + s * -1.0, 1.0, 0.0));
  }
  vF = vec4(t, w, aRoot.w, aAng.w); vP = vec2(part, u);
  vL = p;
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

export const BIRD_FRAG = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform float uGuard, uHurt, uGlow;
varying vec3 vW, vN, vL;
varying vec4 vF;
varying vec2 vP;
void main() {
  if (uClip > 0.5 && vW.y < 0.0) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN);
  bool under = dot(n, v) < 0.0;
  if (under) n = -n;
  float gloss = 1.0, thin = 0.0, shaft = 0.0, ao = 1.0;
  vec3 al;
  vec3 ink = vec3(0.016, 0.030, 0.072);
  if (vP.x < 0.5) {
    // Bulu badan: sisik lunak bersusun, dibaca dari letak di badan.
    vec2 q = vec2(vL.z * 17.0, atan(vL.x, vL.y) * 4.6);
    q.y += mod(floor(q.x), 2.0) * 0.5;
    vec2 f = fract(q) - vec2(0.0, 0.5);
    float tuft = smoothstep(1.0, 0.55, f.x + f.y * f.y * 1.8);
    float strand = noise(vec2(q.y * 22.0, q.x * 2.4));
    ao = mix(0.80, 1.0, tuft) * (0.74 + 0.45 * strand);
    float low = smoothstep(0.055, -0.055, vL.y + (strand - 0.5) * 0.05);
    vec3 belly = mix(vec3(0.46, 0.37, 0.27), vec3(0.34, 0.24, 0.17), smoothstep(0.1, 0.6, vL.z));
    vec3 rust = vec3(0.150, 0.036, 0.017) * (0.7 + 0.6 * strand);
    al = mix(ink, belly, low * smoothstep(-0.52, -0.36, vL.z));
    float ragged = (noise(vec2(vL.x * 26.0, vL.z * 40.0 + vL.y * 30.0)) - 0.5) * 0.09;
    float throat = smoothstep(-0.44, -0.55, vL.z + ragged) * smoothstep(0.015, -0.035, vL.y + ragged * 0.4);
    float brow = smoothstep(-0.68, -0.735, vL.z) * smoothstep(-0.80, -0.765, vL.z) * smoothstep(0.02, 0.06, vL.y);
    al = mix(al, rust, max(throat, brow));
    al = mix(al, ink * 0.7, smoothstep(0.075, 0.0, abs(vL.z + 0.44 + ragged)) * low * 0.75);
    float bill = smoothstep(-0.765, -0.79, vL.z);
    al = mix(al, vec3(0.012), bill);
    gloss = (1.0 - low) * (1.0 - max(throat, brow));
    n = normalize(n + vec3(0.0, 0.0, 1.0) * (tuft - 0.5) * 0.18 * (1.0 - bill) + (strand - 0.5) * 0.22);
    vec2 eye = vec2(vL.z + 0.655, vL.y - 0.058);
    float er = length(eye);
    al = mix(al, vec3(0.006), smoothstep(0.075, 0.035, length(eye * vec2(0.55, 1.2))) * step(0.06, abs(vL.x)));
    if (er < 0.033 && abs(vL.x) > 0.08) { al = vec3(0.002); gloss = 2.4; n = normalize(vN + vec3(0.0, eye.y, eye.x) * 14.0); ao = 1.0; }
  } else {
    float t = vF.x, w = vF.y, row = vF.z;
    shaft = smoothstep(0.11, 0.02, abs(w)) * smoothstep(1.0, 0.7, t);
    float barb = noise(vec2((t * 3.0 + abs(w) * 0.55) * 26.0, vF.w * 50.0 + w * 1.6));
    // Celah alami di tepi bulu
    if (abs(w) > 0.70 && noise(vec2(t * 13.0 + vF.w * 70.0, w * 2.0)) > 0.80) discard;
    float tone = 0.80 + 0.45 * vF.w;
    if (vP.x > 1.5) {
      al = ink * tone;
      float spot = smoothstep(0.10, 0.04, abs(t - 0.40)) * step(0.35, vP.y) * step(row, 0.5);
      al = mix(al, vec3(0.42, 0.40, 0.36), spot * 0.8);
    } else if (row < -0.5) {
      al = mix(vec3(0.30, 0.235, 0.18), vec3(0.17, 0.14, 0.125), t) * tone;
      gloss = 0.15;
    } else if (row < 0.5) {
      al = mix(vec3(0.020, 0.024, 0.040), vec3(0.036, 0.030, 0.030), t) * tone;
      gloss = 0.55;
      if (under) { al = mix(vec3(0.145, 0.125, 0.115), vec3(0.075, 0.064, 0.060), t) * tone; gloss = 0.2; }
    } else {
      al = mix(ink, vec3(0.022, 0.055, 0.115), vF.w * 0.7) * tone;
      if (under) al = vec3(0.12, 0.10, 0.09);
    }
    al *= 0.72 + 0.5 * barb;
    al = mix(al, al * 2.0 + 0.012, shaft * 0.7);
    // Bulu di atas menaungi pangkal bulu di bawahnya.
    ao = mix(0.42, 1.0, smoothstep(row > 0.5 ? 0.20 : 0.10, row > 0.5 ? 0.85 : 0.62, t)) * (1.0 - 0.22 * smoothstep(0.55, 1.0, abs(w)));
    thin = row < 0.5 ? smoothstep(0.15, 0.9, t) : 0.15;
    n = normalize(n + (barb - 0.5) * 0.14);
  }
  vec3 sun = uSunTint * vec3(5.0, 2.4, 1.1);
  float nl = max(dot(n, uSunDir), 0.0), nv = max(dot(n, v), 0.0);
  vec3 sky = uAmbTint * mix(vec3(0.20, 0.15, 0.13), vec3(0.50, 0.60, 0.86), 0.5 + 0.5 * n.y) + vec3(2.2, 0.42, 0.06) * uMagma * (0.5 - 0.5 * n.y);
  vec3 c = al * (sky + sun * nl) * ao;
  // Kilap biru baja yang berubah menurut sudut pandang.
  vec3 r = reflect(-v, n);
  vec3 env = skyColor(normalize(vec3(r.x, abs(r.y) + 0.04, r.z)));
  float fr = pow(1.0 - nv, 3.0);
  vec3 irid = mix(vec3(0.18, 0.42, 1.0), vec3(0.26, 0.40, 0.88), clamp(fr * 1.4, 0.0, 1.0));
  c += (env * 0.8 + uAmbTint * vec3(0.05, 0.07, 0.12)) * irid * gloss * (0.13 + 0.62 * fr) * ao;
  vec3 h = normalize(v + uSunDir);
  c += sun * irid * gloss * ao * (pow(max(dot(n, h), 0.0), 22.0) * 0.10 + pow(max(dot(n, h), 0.0), 220.0) * 0.5);
  // Cahaya tembus di bulu terbang saat menghadap matahari.
  float through = pow(max(dot(-v, uSunDir), 0.0), 4.0);
  c += uSunTint * vec3(1.25, 0.46, 0.14) * thin * through * 0.55 * (1.0 - shaft * 0.7);
  c += uSunTint * vec3(1.0, 0.55, 0.26) * pow(1.0 - nv, 4.0) * (0.10 + through * 0.9);
  // Cahaya roh merambat di tulang bulu hanya saat ia mengerahkan tenaga.
  vec3 gold = vec3(3.0, 1.45, 0.40);
  float vein = vP.x < 0.5 ? 0.0 : shaft * vF.x * (abs(vF.z) < 0.5 ? 0.9 : 0.22) + smoothstep(0.80, 1.0, vF.x) * 0.5 * step(vF.z, 0.5);
  c += gold * vein * uGlow + gold * uGuard * (0.03 + pow(1.0 - nv, 3.0) * 0.75 + vein * 0.6);
  c = mix(c, vec3(2.2, 0.26, 0.06), uHurt * 0.6);
  gl_FragColor = vec4(applyFog(c, vW, cameraPosition), 1.0);
}`;
