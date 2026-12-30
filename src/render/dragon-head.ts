import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { meshFromSdf, smin } from './surface-nets';

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const k = Math.hypot(x / rx, y / ry, z / rz);
  return (k - 1) * Math.min(rx, ry, rz);
}

/** Kapsul meruncing dari a ke b. */
function cone(
  x: number, y: number, z: number,
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const t = clamp01(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(ra, rb, t);
}

/** Tanduk melengkung: rangkaian kapsul. */
function horn(x: number, y: number, z: number, pts: readonly (readonly [number, number, number, number])[]): number {
  let d = 1e9;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    d = Math.min(d, cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]));
  }
  return d;
}

/** Tengkorak atas. Moncong ke -Z, simetri di X. */
function skull(x0: number, y: number, z: number): number {
  const x = Math.abs(x0);
  let d = ellipsoid(x, y - 0.5, z - 1.2, 3.0, 2.5, 4.0);
  d = smin(d, cone(x, y, z, 0, 0.75, -1, 0, 0.1, -8.4, 2.1, 1.15), 1.6);
  d = smin(d, cone(x, y, z, 0.95, 0.1, -3, 0.62, -0.25, -8.3, 1.15, 0.72), 0.8);
  // Punggung hidung bergerigi
  for (let i = 0; i < 4; i++) d = smin(d, ellipsoid(x, y - (2.35 - i * 0.34), z + 1.6 + i * 1.75, 0.38, 0.55, 0.85), 0.55);
  // Lubang hidung
  d = smin(d, ellipsoid(x - 0.62, y - 0.95, z + 8.35, 0.5, 0.5, 0.75), 0.5);
  d = Math.max(d, -(ellipsoid(x - 0.85, y - 1.05, z + 8.85, 0.24, 0.22, 0.55)));
  // Alis berat yang menaungi mata
  d = smin(d, cone(x, y, z, 1.35, 1.9, -3.9, 2.75, 2.75, 0.8, 0.45, 0.8), 0.6);
  // Rongga mata
  d = Math.max(d, -ellipsoid(x - 2.42, y - 1.42, z + 1.75, 0.95, 0.62, 1.25));
  // Tulang pipi menjalar menjadi duri rahang
  d = smin(d, cone(x, y, z, 2.05, 0.1, -2.6, 3.15, -0.35, 2.4, 0.55, 0.95), 0.8);
  d = smin(d, horn(x, y, z, [[3.0, -0.4, 2.2, 0.7], [4.2, -0.55, 4.6, 0.42], [4.8, 0.2, 6.6, 0.06]]), 0.6);
  d = smin(d, horn(x, y, z, [[2.7, 1.2, 2.6, 0.62], [4.0, 1.9, 5.0, 0.4], [4.6, 3.0, 7.2, 0.05]]), 0.55);
  // Tanduk utama
  d = smin(d, horn(x, y, z, [
    [1.45, 2.4, 1.6, 0.98], [2.0, 4.2, 4.0, 0.82], [2.65, 5.4, 7.2, 0.6], [3.05, 5.9, 10.4, 0.34], [2.9, 6.7, 13.4, 0.05],
  ]), 0.75);
  // Langit-langit mulut dibuat cekung
  d = Math.max(d, -ellipsoid(x, y + 1.25, z + 4.4, 1.25, 1.0, 4.6));
  // Gigi atas
  for (let i = 0; i < 7; i++) {
    const tz = -8.2 + i * 0.95;
    const tx = 0.72 + i * 0.13;
    const len = i === 1 ? 1.5 : i % 2 === 0 ? 0.75 : 1.0;
    d = smin(d, cone(x, y, z, tx, -0.55, tz, tx + 0.05, -0.75 - len, tz + 0.22, 0.24, 0.02), 0.12);
  }
  return d;
}

function jawbone(x0: number, y: number, z: number): number {
  const x = Math.abs(x0);
  let d = cone(x, y, z, 2.0, -0.2, 0.4, 0.75, -0.55, -7.6, 0.85, 0.52);
  d = smin(d, cone(x, y, z, 0, -0.75, -0.6, 0, -0.75, -7.4, 1.1, 0.62), 0.8);
  d = smin(d, horn(x, y, z, [[0.3, -1.3, -6.6, 0.4], [0.4, -2.3, -6.2, 0.2], [0.4, -2.9, -5.4, 0.03]]), 0.35);
  d = smin(d, horn(x, y, z, [[1.0, -1.2, -3.8, 0.4], [1.3, -2.2, -3.0, 0.2], [1.4, -2.7, -2.0, 0.03]]), 0.35);
  for (let i = 0; i < 6; i++) {
    const tz = -7.5 + i * 1.0;
    const tx = 0.72 + i * 0.17;
    const len = i === 0 ? 1.3 : i % 2 === 0 ? 0.65 : 0.9;
    d = smin(d, cone(x, y, z, tx, -0.1, tz, tx, 0.1 + len, tz + 0.2, 0.21, 0.02), 0.12);
  }
  return d;
}

export interface DragonHead {
  readonly group: Group;
  readonly jaw: Group;
  readonly eyes: ShaderMaterial;
  readonly maw: ShaderMaterial;
  readonly geometries: BufferGeometry[];
}

/** Atribut aTeeth menandai gigi dan ujung tanduk agar berwarna tulang. */
function markBone(g: BufferGeometry, jaw: boolean): BufferGeometry {
  const p = g.attributes.position as BufferAttribute;
  const a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const z = p.getZ(i);
    const x = Math.abs(p.getX(i));
    const teeth = jaw ? clamp01((y - 0.42) * 3) * (z < -2 ? 1 : 0) : clamp01((-0.85 - y) * 3) * (z < -2 ? 1 : 0);
    const horns = jaw ? 0 : clamp01((y - 3.4) * 0.5) * 0.65 + clamp01((x - 3.6) * 0.8) * 0.5;
    a[i] = Math.min(1, teeth + horns);
  }
  g.setAttribute('aBone', new BufferAttribute(a, 1));
  return g;
}

export function buildDragonHead(skin: ShaderMaterial): DragonHead {
  const upperGeo = markBone(meshFromSdf(skull, [-5.6, -3, -9.8], [5.6, 7.4, 14], 0.2), false);
  const jawGeo = markBone(meshFromSdf(jawbone, [-3.2, -3.3, -8.6], [3.2, 1.9, 1.8], 0.17), true);
  const eyeGeo = new SphereGeometry(1, 20, 14);
  const mawGeo = new SphereGeometry(1, 20, 14);
  const eyes = new ShaderMaterial({
    uniforms: { uGlow: { value: 1 }, uLid: { value: 0 }, uWide: { value: 0 }, uSky: { value: new Color() } },
    vertexShader: `varying vec3 vP, vW, vN; void main(){ vP = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `uniform float uGlow, uLid, uWide; uniform vec3 uSky; varying vec3 vP, vW, vN;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 q = vec2(vP.z + 0.22, vP.y - 0.02); float r = length(q * vec2(1.0, 0.92)), a = atan(q.y, q.x);
        float fib = ns(vec2(a * 9.0, r * 5.0)) * 0.6 + ns(vec2(a * 23.0, r * 9.0 + 4.0)) * 0.4;
        float slit = smoothstep(0.0, 0.055, abs(q.x) - mix(0.055, 0.135, uWide) * (1.0 - q.y * q.y * 2.4));
        vec3 iris = mix(vec3(1.55, 0.62, 0.075), vec3(0.42, 0.075, 0.010), smoothstep(0.10, 0.58, r)) * (0.35 + 1.1 * fib);
        iris += vec3(1.3, 0.55, 0.08) * smoothstep(0.17, 0.0, abs(r - 0.20)) * 0.45;
        vec3 c = mix(iris * slit * (0.35 + 0.9 * uGlow), vec3(0.030, 0.012, 0.008), smoothstep(0.52, 0.62, r));
        vec3 v = normalize(cameraPosition - vW), n = normalize(vN), rf = reflect(-v, n);
        c += uSky * 1.6 * (0.04 + 0.9 * pow(1.0 - max(dot(n, v), 0.0), 4.0)) + vec3(2.6, 2.3, 2.0) * smoothstep(0.965, 0.985, dot(rf, normalize(vec3(-0.35, 0.75, 0.55))));
        // Kelopak menutup dari atas dan bawah
        float lid = smoothstep(-0.03, 0.03, abs(vP.y + 0.05) - mix(0.72, -0.05, uLid) + vP.z * vP.z * 0.18);
        c = mix(c, vec3(0.030, 0.034, 0.028) * (0.6 + 0.8 * ns(vP.zy * 9.0)) + uSky * 0.10, lid);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const maw = new ShaderMaterial({
    uniforms: { uCharge: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uCharge, uTime; varying vec3 vP;
      void main(){ float f = 0.75 + 0.25 * sin(uTime * 21.0 + vP.z * 7.0) * sin(uTime * 13.0 + vP.x * 9.0); float deep = smoothstep(-1.0, 0.8, vP.z);
      gl_FragColor = vec4(mix(vec3(0.05, 0.006, 0.003), vec3(7.0, 1.9, 0.28), deep * uCharge) * f, 1.0); }`,
  });
  const group = new Group();
  const jaw = new Group();
  group.add(new Mesh(upperGeo, skin), jaw);
  jaw.position.set(0, -0.9, 0.9);
  jaw.add(new Mesh(jawGeo, skin));
  for (const s of [-1, 1]) {
    const eye = new Mesh(eyeGeo, eyes);
    eye.position.set(s * 1.98, 1.42, -1.75);
    eye.scale.set(0.42, 0.56, 0.78);
    group.add(eye);
  }
  const mouth = new Mesh(mawGeo, maw);
  mouth.position.set(0, -0.75, -1.6);
  mouth.scale.set(1.35, 0.85, 3.4);
  group.add(mouth);
  return { group, jaw, eyes, maw, geometries: [upperGeo, jawGeo, eyeGeo, mawGeo] };
}
