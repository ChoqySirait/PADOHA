import {
  AdditiveBlending, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide,
  FloatType, HalfFloatType, InstancedMesh, Matrix4, Mesh, NearestFilter, PerspectiveCamera, PlaneGeometry, Quaternion, RGBAFormat, Scene,
  ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer, BackSide, IcosahedronGeometry,
} from 'three';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { ATMOSPHERE_GLSL } from './render/atmosphere';
import { WAVE_GLSL, waveHeight } from './game/waves';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new Scene();
const camera = new PerspectiveCamera(52, 1, 0.5, 3000);
const sun = new Vector3(0.28, 0.085, -1).normalize();
const uTime = { value: 0 }, uSunDir = { value: sun }, uStorm = { value: 1 };
const shared = { uTime, uSunDir, uStorm };

// Langit
scene.add(new Mesh(new SphereGeometry(2000, 32, 24), new ShaderMaterial({
  side: BackSide, depthWrite: false, uniforms: shared,
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `${ATMOSPHERE_GLSL} uniform float uTime; varying vec3 vD;
  void main(){ vec3 d = normalize(vD); vec3 c = skyColor(d);
    if (d.y > 0.0) { vec2 p = d.xz / (d.y + 0.14) * 1.5; float n = fbm(p * vec2(1.0,1.7) + uTime * 0.008);
      float cl = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.12, d.y);
      float edge = smoothstep(0.42, 0.55, n) - smoothstep(0.55, 0.75, n);
      float s = pow(max(dot(d,uSunDir),0.0), 5.0);
      c = mix(c, vec3(0.05,0.052,0.08) + vec3(0.9,0.33,0.12)*s*0.45, cl*0.85); c += vec3(1.0,0.45,0.18)*edge*s*0.5*smoothstep(0.0,0.12,d.y); }
    gl_FragColor = vec4(c,1.0); }`,
})));

// Dinding kaldera
{
  const g = new PlaneGeometry(1900, 1900, 300, 300).rotateX(-Math.PI / 2);
  const p = g.attributes.position as BufferAttribute;
  const h2 = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b; };
  const ridge = (x: number, y: number): number => { let s = 0, a = 0.5, f = 1, w = 1; for (let o = 0; o < 6; o++) { let n = 1 - Math.abs(vn(x * f + o * 17, y * f) * 2 - 1); n *= n * w; w = Math.min(1, n * 2); s += n * a; f *= 2.03; a *= 0.44; } return s; };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) + (vn(x * 0.006, z * 0.006) - 0.5) * 220;
    const rim = Math.min(1, Math.max(0, (r - 430) / 330)); const s = rim * rim * (3 - 2 * rim);
    p.setY(i, -14 + s * (70 + vn(x * 0.0035 + 3, z * 0.0035) * 70 + ridge(x * 0.0034 + 9, z * 0.0034 + 4) * 95));
  }
  g.computeVertexNormals();
  scene.add(new Mesh(g, new ShaderMaterial({ uniforms: shared,
    vertexShader: `varying vec3 vW, vN; void main(){ vW = (modelMatrix*vec4(position,1.0)).xyz; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
    fragmentShader: `${ATMOSPHERE_GLSL} varying vec3 vW, vN; void main(){ vec3 n = normalize(vN); float r = fbm(vW.xz*0.06 + vW.y*0.05);
      n = normalize(n + (vec3(noise(vW.yz*0.25), 0.5, noise(vW.xy*0.25)) - 0.5) * 0.7);
      vec3 rock = mix(vec3(0.05,0.045,0.05), vec3(0.11,0.085,0.075), r); vec3 grass = vec3(0.035,0.06,0.04);
      vec3 al = mix(rock, grass, smoothstep(0.62,0.85,n.y) * smoothstep(160.0,60.0,vW.y));
      float d = max(dot(n,uSunDir),0.0); vec3 c = al*(vec3(0.35,0.42,0.6)*(0.4+0.6*n.y) + vec3(3.4,1.5,0.65)*d);
      gl_FragColor = vec4(applyFog(c, vW, cameraPosition),1.0); }` })));
}

// Naga: silinder statis, tulang dibaca dari DataTexture
const N = 128, SP = 1.55;
const data = new Float32Array(N * 2 * 4);
const spineTex = new DataTexture(data, N, 2, RGBAFormat, FloatType);
spineTex.minFilter = spineTex.magFilter = NearestFilter;
const pts = Array.from({ length: N }, () => new Vector3()), nor = Array.from({ length: N }, () => new Vector3()), tan = Array.from({ length: N }, () => new Vector3());
const radius = (u: number): number => 4.3 * Math.pow(Math.min(1, u * 9 + 0.5), 0.8) * Math.pow(1 - u, 0.55) + 0.05;
function pose(t: number): void {
  for (let i = 0; i < N; i++) { const s = i * SP, a = s * 0.052;
    pts[i]!.set(-34 + s * 0.52 + Math.sin(a * 0.9 + t * 0.2) * 14, Math.cos(a * 1.18 - 0.42 + Math.sin(t * 0.3) * 0.05) * 23 + 3 - s * 0.03, -52 - Math.sin(a * 0.8) * 34); }
  for (let i = 0; i < N; i++) tan[i]!.subVectors(pts[Math.min(N - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
  nor[0]!.set(0, 1, 0).addScaledVector(tan[0]!, -tan[0]!.y).normalize();
  for (let i = 1; i < N; i++) {
    // Transport paralel, lalu ditarik pelan ke arah atas supaya sirip selalu di punggung.
    const flat = 1 - Math.abs(tan[i]!.y);
    nor[i]!.copy(nor[i - 1]!); nor[i]!.y += 0.35 * flat;
    nor[i]!.addScaledVector(tan[i]!, -nor[i]!.dot(tan[i]!)).normalize();
  }
  for (let i = 0; i < N; i++) { data.set([pts[i]!.x, pts[i]!.y, pts[i]!.z, radius(i / (N - 1))], i * 4); data.set([nor[i]!.x, nor[i]!.y, nor[i]!.z, 0], (N + i) * 4); }
  spineTex.needsUpdate = true;
}
const SPINE_GLSL = `uniform sampler2D uSpine; const float SN = ${N}.0;
vec4 sp(float u, float row){ float x = clamp(u,0.0,1.0)*(SN-1.0); float i = floor(x); vec4 a = texelFetch(uSpine, ivec2(int(i),int(row)),0); vec4 b = texelFetch(uSpine, ivec2(int(min(i+1.0,SN-1.0)),int(row)),0); return mix(a,b,x-i); }
void frame(float u, out vec3 c, out vec3 t, out vec3 n, out vec3 b, out float r){ vec4 p = sp(u,0.0); c = p.xyz; r = p.w; t = normalize(sp(u+0.008,0.0).xyz - sp(u-0.008,0.0).xyz); n = sp(u,1.0).xyz; n = normalize(n - t*dot(n,t)); b = cross(t,n); }`;
const uSpine = { value: spineTex }, uBird = { value: new Vector3() };
const NAGA_FRAG = `${ATMOSPHERE_GLSL} uniform float uTime; uniform vec3 uBird; varying vec3 vW, vN; varying vec2 vUv2; varying float vSpike;
void main(){ vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
  vec2 q = vec2(vUv2.x*150.0, vUv2.y*26.0); float row = floor(q.x); q.y += mod(row,2.0)*0.5; vec2 f = fract(q)-vec2(0.5); float dS = length(f*vec2(0.85,1.0)+vec2(0.25,0.0));
  float scale = smoothstep(0.62,0.35,dS); float gap = smoothstep(0.46,0.6,dS);
  if (vSpike > 0.5) { scale = 0.6; gap = 0.0; }
  vec3 al = mix(vec3(0.018,0.02,0.028), vec3(0.075,0.07,0.085), scale);
  n = normalize(n + vec3(f.x, 0.0, f.y)*0.35*(1.0-step(0.5,vSpike)));
  float d = max(dot(n,uSunDir),0.0); float rim = pow(1.0-max(dot(n,v),0.0),3.0); vec3 h = normalize(v+uSunDir);
  vec3 c = al*(vec3(0.4,0.5,0.75)*(0.5+0.5*n.y)+vec3(4.0,1.7,0.7)*d);
  c += vec3(1.0,0.45,0.2)*pow(max(dot(n,h),0.0),46.0)*0.9 + skyColor(reflect(-v,n)*vec3(1,sign(reflect(-v,n).y),1))*rim*0.75;
  float pulse = 0.5+0.5*sin(vUv2.x*42.0 + uTime*2.4); float belly = (1.0-step(0.5,vSpike))*smoothstep(0.27,0.12,abs(vUv2.y-0.5)); 
  c += vec3(2.3,0.36,0.05)*gap*belly*(0.2+pulse*0.8);
  float bd = distance(uBird,vW); c += al*vec3(15.0,8.5,3.0)/(1.0+bd*bd*0.10)*(0.35+max(dot(n,normalize(uBird-vW)),0.0));
  c *= smoothstep(-3.0,3.0,vW.y)*0.75+0.25;
  gl_FragColor = vec4(applyFog(c,vW,cameraPosition),1.0); }`;
const body = new Mesh(new CylinderGeometry(1, 1, 1, 28, 420, true), new ShaderMaterial({ uniforms: { ...shared, uSpine, uBird }, side: DoubleSide,
  vertexShader: `${SPINE_GLSL} varying vec3 vW, vN; varying vec2 vUv2; varying float vSpike; void main(){ float u = uv.y; vec3 c,t,n,b; float r; frame(u,c,t,n,b,r); float a = uv.x*6.2831853; vec3 o = n*cos(a)*1.06 + b*sin(a)*0.94; vN = normalize(o); vW = c + o*r; vUv2 = uv.yx; vSpike = 0.0; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
  fragmentShader: NAGA_FRAG }));
body.frustumCulled = false; scene.add(body);
{ // Sirip punggung (instanced)
  const M = 92, g = new ConeGeometry(0.42, 1, 5, 4).translate(0, 0.5, 0); const s = new InstancedMesh(g, new ShaderMaterial({ uniforms: { ...shared, uSpine, uBird }, side: DoubleSide,
    vertexShader: `${SPINE_GLSL} varying vec3 vW, vN; varying vec2 vUv2; varying float vSpike; void main(){ float id = float(gl_InstanceID); float u = 0.035 + id/${M}.0*0.93; vec3 c,t,n,b; float r; frame(u,c,t,n,b,r); float s = r*(0.62+0.25*sin(id*2.1)); vec3 p = position; vec3 l = b*p.x*s*0.45 + n*(p.y*s*1.25 + r*0.96) + t*(p.z*s + p.y*p.y*s*0.95); vW = c + l; vN = normalize(b*normal.x*1.6 + n*normal.y + t*normal.z); vUv2 = vec2(u,0.0); vSpike = 1.0; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
    fragmentShader: NAGA_FRAG }), M); s.frustumCulled = false; scene.add(s); }
const headMat = new ShaderMaterial({ uniforms: { ...shared, uBird }, side: DoubleSide,
  vertexShader: `varying vec3 vW, vN; varying vec2 vUv2; varying float vSpike; void main(){ mat4 m = modelMatrix; vW = (m*vec4(position,1.0)).xyz; vN = normalize(mat3(m)*normal); vUv2 = vec2(position.z*0.02, 0.0); vSpike = 1.0; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`, fragmentShader: NAGA_FRAG });
const glow = (r: number, g: number, b: number): ShaderMaterial => new ShaderMaterial({ side: DoubleSide, vertexShader: `void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`, fragmentShader: `void main(){ gl_FragColor = vec4(${r.toFixed(2)},${g.toFixed(2)},${b.toFixed(2)},1.0); }` });
const head = new Mesh(new BufferGeometry(), headMat);
{ // Kepala: elipsoid dipahat, moncong ke -Z
  const g = new IcosahedronGeometry(1, 24); const p = g.attributes.position as BufferAttribute; const v = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = Math.max(0, -v.z); const w = 1 - f * 0.52;
    const brow = Math.exp(-((v.z + 0.12) ** 2) * 14 - (Math.abs(v.x) - 0.55) ** 2 * 16) * Math.max(0, v.y) * 0.5;
    const nostril = Math.exp(-((v.z + 0.9) ** 2) * 40) * Math.max(0, v.y) * 0.35;
    p.setXYZ(i, v.x * w * 3.9, (v.y * (1 - f * 0.3) + brow + nostril) * (v.y > 0 ? 3.9 : 1.9), v.z * (v.z < 0 ? 8.6 : 5.6)); }
  g.computeVertexNormals(); head.geometry = g;
  const jaw = new Mesh(new SphereGeometry(1, 24, 16).scale(2.3, 1.15, 6.4).translate(0, -0.6, -3.9), headMat); jaw.position.set(0, -1.7, 2.2); jaw.rotation.x = -0.36; head.add(jaw);
  for (const sx of [-1, 1]) {
    for (const [l, rx, rz, y, z] of [[9, 1.05, 0.42, 1.9, 1.6], [5.5, 1.25, 0.95, 0.8, 2.2], [3.4, 1.35, 1.4, -0.4, 2.0]] as const) {
      const hg = new ConeGeometry(0.62 * (l / 9) + 0.18, l, 8, 14).translate(0, l / 2, 0); const hp = hg.attributes.position as BufferAttribute;
      for (let i = 0; i < hp.count; i++) { const y0 = hp.getY(i) / l; hp.setZ(i, hp.getZ(i) - y0 * y0 * l * 0.32); } hg.computeVertexNormals();
      const h = new Mesh(hg, headMat); h.position.set(sx * 1.9, y, z); h.rotation.set(rx, 0, -sx * rz); head.add(h); }
    const eye = new Mesh(new SphereGeometry(0.42, 12, 10).scale(0.6, 0.62, 1.25), glow(7, 2.4, 0.4)); eye.position.set(sx * 2.42, 1.15, -2.7); eye.rotation.z = sx * 0.3; head.add(eye);
    for (let k = 0; k < 6; k++) { const f = new Mesh(new ConeGeometry(0.17, 0.95 - k * 0.09, 6), headMat); f.position.set(sx * (1.15 + k * 0.17), -1.0, -6.6 + k * 0.95); f.rotation.x = Math.PI; head.add(f); }
  }
  const maw = new Mesh(new SphereGeometry(1, 16, 12).scale(1.5, 1.0, 3.3), glow(3.4, 0.7, 0.09)); maw.position.set(0, -1.75, -1.6); maw.rotation.x = -0.2; head.add(maw);
  head.scale.setScalar(1.12); scene.add(head);
}

// Burung layang-layang
const bird = new Mesh(new BufferGeometry(), new ShaderMaterial({ uniforms: { ...shared, uFlap: { value: 0 } }, side: DoubleSide,
  vertexShader: `uniform float uFlap; varying vec3 vW; varying float vT; void main(){ vec3 p = position; float s = abs(p.x); float a = uFlap*(0.35+s*0.32); if (s>0.12) { p.y += sin(a)*(s-0.12); } vT = s; vW = (modelMatrix*vec4(p,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
  fragmentShader: `varying vec3 vW; varying float vT; void main(){ vec3 n = normalize(cross(dFdx(vW),dFdy(vW))); float l = 0.55+0.45*abs(n.y); gl_FragColor = vec4(mix(vec3(1.15,0.78,0.42),vec3(2.0,0.9,0.22),smoothstep(0.6,2.6,vT))*l,1.0); }` }));
{ const v: number[] = []; const tri = (...a: number[][]): void => { for (const q of a) v.push(...(q as [number, number, number])); };
  const nose = [0, 0, -1.05], top = [0, 0.27, -0.3], bot = [0, -0.23, -0.2], back = [0, 0.05, 0.85];
  for (const s of [-1, 1]) { const side = [s * 0.25, 0, -0.25];
    tri(nose, side, top); tri(nose, bot, side); tri(top, side, back); tri(bot, back, side);
    const r0 = [s * 0.16, 0.08, -0.55], r1 = [s * 0.16, 0.05, 0.25], m0 = [s * 1.15, 0.2, -0.72], m1 = [s * 1.05, 0.14, 0.06], e0 = [s * 2.0, 0.17, -0.2], tip = [s * 2.75, 0.06, 0.85];
    tri(r0, m0, r1); tri(m0, m1, r1); tri(m0, e0, m1); tri(e0, tip, m1);
    tri([0, 0.05, 0.6], [s * 0.2, 0.03, 0.95], [s * 0.62, 0, 2.35]); }
  bird.geometry.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); bird.frustumCulled = false; scene.add(bird); }

// Pita cahaya melilit ruas naga
const RN = 200, ribGeo = new BufferGeometry(), ribPos = new Float32Array(RN * 6), ribT = new Float32Array(RN * 2), idx: number[] = [];
for (let i = 0; i < RN; i++) { ribT[i * 2] = ribT[i * 2 + 1] = i / (RN - 1); if (i < RN - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
ribGeo.setAttribute('position', new BufferAttribute(ribPos, 3)); ribGeo.setAttribute('t', new BufferAttribute(ribT, 1)); ribGeo.setIndex(idx);
const ribbon = new Mesh(ribGeo, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  vertexShader: `attribute float t; varying float vT; void main(){ vT=t; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `varying float vT; void main(){ gl_FragColor = vec4(mix(vec3(0.9,0.22,0.03), vec3(2.6,1.25,0.34), vT), pow(vT,0.7)); }` }));
ribbon.frustumCulled = false; scene.add(ribbon);
const BIND = 58, tmp = new Vector3(), bin = new Vector3(), nrm = new Vector3(), axs = new Vector3();
function onLoop(a: number, out: Vector3): Vector3 { const k = BIND + a * 0.62, i = Math.floor(k), f = k - i; const c = tmp.lerpVectors(pts[i]!, pts[i + 1]!, f); nrm.lerpVectors(nor[i]!, nor[i + 1]!, f).normalize(); axs.lerpVectors(tan[i]!, tan[i + 1]!, f); bin.crossVectors(axs, nrm).normalize(); const r = radius(k / (N - 1)) + 2.4;
  return out.copy(c).addScaledVector(nrm, Math.cos(a) * r).addScaledVector(bin, Math.sin(a) * r); }

// Air
const water = new Mesh(new PlaneGeometry(1500, 1500, 420, 420).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: { ...shared, uBird, uSpine },
  vertexShader: `${WAVE_GLSL} uniform float uTime,uStorm; varying vec3 vW; void main(){ vec3 p = position; float r = length(p.xz)/750.0; p.xz *= mix(0.25,1.0,r); vW = (modelMatrix*vec4(p,1.0)).xyz; vW.y = waveHeight(vW.xz,uTime,uStorm); gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
  fragmentShader: `${ATMOSPHERE_GLSL} ${WAVE_GLSL} ${SPINE_GLSL} uniform float uTime,uStorm; uniform vec3 uBird; varying vec3 vW;
  void main(){ vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float e = 0.35; float h0 = waveHeight(vW.xz,uTime,uStorm);
    vec3 n = vec3(h0-waveHeight(vW.xz+vec2(e,0),uTime,uStorm), e, h0-waveHeight(vW.xz+vec2(0,e),uTime,uStorm));
    float k = 1.0/(1.0+dist*0.012); vec2 q = vW.xz*0.55; float a1 = fbm(q+uTime*0.35), a2 = fbm(q+vec2(0.35,0)+uTime*0.35), a3 = fbm(q+vec2(0,0.35)+uTime*0.35);
    n = normalize(n + vec3(a1-a2,0.0,a1-a3)*0.55*k);
    float fr = 0.03+0.97*pow(1.0-max(dot(n,V),0.0),5.0); vec3 R = reflect(-V,n); R.y = abs(R.y);
    vec3 deep = vec3(0.006,0.028,0.038), sss = vec3(0.02,0.13,0.12)*smoothstep(0.1,1.3,h0)*(0.4+pow(max(dot(-V,uSunDir),0.0),3.0));
    vec3 c = mix(deep+sss, skyColor(R), fr); c += vec3(1.0,0.5,0.2)*pow(max(dot(R,uSunDir),0.0),260.0)*3.0;
    float near = 1e9; for (int i=0;i<64;i++){ vec4 s = texelFetch(uSpine, ivec2(i*2,0),0); vec3 dl = s.xyz - vW; float d2 = length(vec3(dl.xz, dl.y)) - s.w; near = min(near,d2); }
    float fn = fbm(vW.xz*0.9-uTime*0.5); float fo = smoothstep(6.5,0.0,near + fn*8.0-2.0) + 0.6*smoothstep(0.55,0.75,fn)*smoothstep(16.0,3.0,near); c = mix(c, vec3(0.95,0.72,0.58), min(fo,1.0)*0.8);
    c += vec3(1.0,0.22,0.03)*0.10*exp(-max(near,0.0)*0.16);
    vec3 L = uBird - vW; float b = dot(L,L); c += vec3(1.0,0.62,0.25)*pow(max(dot(R,normalize(L)),0.0),30.0)*9.0/(1.0+b*0.02);
    gl_FragColor = vec4(applyFog(c,vW,cameraPosition),1.0); }` }));
water.frustumCulled = false; scene.add(water);

const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, intensity: 0.95, luminanceThreshold: 0.75, luminanceSmoothing: 0.3 }), new SMAAEffect(), new VignetteEffect({ darkness: 0.5, offset: 0.28 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
function resize(): void { composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const P = new Vector3(), Q = new Vector3(), m = new Matrix4(), up = new Vector3(), q0 = new Quaternion();
function frame(t: number): void {
  uTime.value = t; pose(t);
  const lead = 6.0 + t * 1.7;
  const wrap = lead % (Math.PI * 2) + Math.PI * 2;
  for (let i = 0; i < RN; i++) { const a = wrap - (1 - i / (RN - 1)) * 7.6; onLoop(a, P); onLoop(a + 0.01, Q); const w = 0.05 + 0.4 * (i / RN);
    up.subVectors(P, tmp).normalize(); bin.subVectors(Q, P).normalize().cross(up).multiplyScalar(w);
    ribPos.set([P.x - bin.x, P.y - bin.y, P.z - bin.z, P.x + bin.x, P.y + bin.y, P.z + bin.z], i * 6); }
  ribGeo.attributes.position!.needsUpdate = true;
  onLoop(wrap + 0.08, P); onLoop(wrap + 0.14, Q); up.subVectors(P, tmp).normalize(); bird.position.copy(P); m.lookAt(P, Q, up); q0.setFromRotationMatrix(m); bird.quaternion.copy(q0); bird.scale.setScalar(1.45);
  uBird.value.copy(P); (bird.material as ShaderMaterial).uniforms.uFlap!.value = Math.sin(t * 14) * 0.8;
  head.position.copy(pts[0]!).addScaledVector(tan[0]!, -0.6); Q.copy(head.position).addScaledVector(tan[0]!, -4).add(tmp.set(-1.0, -1.6, 2.6)); m.lookAt(head.position, Q, up.set(0, 1, 0)); head.quaternion.setFromRotationMatrix(m);
  camera.position.set(-9 + Math.sin(t * 0.1) * 3, 6.5 + waveHeight(-9, 12, t) * 0.4, 12); camera.lookAt(-7, 14.5, -50);
  composer.render();
}
const still = new URLSearchParams(location.search).get('t');
if (still !== null) { (window as unknown as { shot: (t: number) => void }).shot = frame; frame(Number(still)); } else { renderer.setAnimationLoop((ms) => frame(ms / 1000)); }
