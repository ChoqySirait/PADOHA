import {
  CustomBlending, DataTexture, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, Scene, ShaderMaterial,
} from 'three';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';

export interface ParticleSpec {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  size: number;
  /** Pertambahan ukuran per detik */
  grow: number;
  r: number; g: number; b: number;
  alpha: number;
  /** 0 = menutupi (asap, percikan), 1 = menambah cahaya (api, bara) */
  glow: number;
  gravity: number;
  drag: number;
  /** Memanjang searah gerak: 0 bulat .. 1 garis */
  streak: number;
  /** 0 gumpalan bertekstur, 1 titik lembut */
  round: number;
}

const STRIDE = 16;

/** Satu kolam partikel, satu draw call, untuk semua efek. */
export class ParticleField {
  readonly mesh: Mesh;
  private readonly geo = new InstancedBufferGeometry();
  private readonly mat: ShaderMaterial;
  private readonly d: Float32Array;
  private readonly pos: InstancedBufferAttribute;
  private readonly vel: InstancedBufferAttribute;
  private readonly col: InstancedBufferAttribute;
  private readonly ext: InstancedBufferAttribute;
  private cursor = 0;
  private budget = 1;
  private liveCount = 0;

  constructor(private readonly scene: Scene, shared: SharedUniforms, puff: DataTexture, private readonly capacity: number) {
    this.d = new Float32Array(capacity * STRIDE);
    const quad = new PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.attributes.position!);
    const attr = (name: string): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(35048);
      this.geo.setAttribute(name, a);
      return a;
    };
    this.pos = attr('aPos');
    this.vel = attr('aVel');
    this.col = attr('aCol');
    this.ext = attr('aExt');
    this.geo.instanceCount = 0;
    this.mat = new ShaderMaterial({
      uniforms: { ...shared, uPuff: { value: puff } },
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aPos, aVel, aCol, aExt;
        varying vec2 vQ; varying vec4 vCol; varying vec3 vExt, vW; varying float vSeed, vH;
        void main() {
          vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
          vec2 q = position.xy * 2.0; vQ = q; vCol = aCol; vExt = aExt.xyz; vSeed = aVel.w; vW = aPos.xyz;
          vec3 vv = (viewMatrix * vec4(aVel.xyz, 0.0)).xyz;
          float sl = length(vv.xy);
          vec2 dir = sl > 1e-3 ? vv.xy / sl : vec2(0.0, 1.0);
          float a = vSeed * 6.283 + (vSeed - 0.5) * aExt.w * 1.6;
          vec2 spin = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
          float st = aExt.y;
          vec2 line = dir * q.y * (1.0 + min(sl * 0.06, 9.0) * st) + vec2(dir.y, -dir.x) * q.x * mix(1.0, 0.32, st);
          vec2 off = mix(spin, line, step(0.01, st)) * aPos.w * 0.5;
          mv.xy += off;
          // Sprite besar memudar sebelum menyentuh air supaya tidak terpotong garis lurus.
          vH = aPos.w < 3.0 ? 1.0 : smoothstep(0.0, aPos.w * 0.30, aPos.y + off.x * viewMatrix[1][0] + off.y * viewMatrix[1][1]);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${ATMOSPHERE_GLSL}
        uniform sampler2D uPuff;
        varying vec2 vQ; varying vec4 vCol; varying vec3 vExt, vW; varying float vSeed, vH;
        void main() {
          float r = length(vQ);
          float soft = exp(-r * r * 4.5) * smoothstep(1.0, 0.6, r);
          float cell = floor(vSeed * 4.0);
          vec4 t = texture2D(uPuff, (vQ * 0.49 + 0.5 + vec2(mod(cell, 2.0), floor(cell * 0.5))) * 0.5);
          float a = mix(t.r, soft, vExt.z) * vCol.a;
          float dc = distance(cameraPosition, vW);
          a *= vH * smoothstep(0.6, 4.0, dc) * mix(smoothstep(-1.2, 1.2, vW.y + vQ.y), 1.0, vExt.x);
          if (a < 0.003) discard;
          vec3 c = vCol.rgb * mix(0.55 + 0.75 * t.g, 1.0, max(vExt.z, vExt.x * 0.7));
          vec3 lit = c * (1.0 + uFlash * 2.0);
          vec3 v = normalize(vW - cameraPosition);
          lit *= 1.0 + 1.5 * pow(max(dot(v, uSunDir), 0.0), 6.0) * (1.0 - vExt.x);
          c = mix(lit, c, vExt.x);
          float f = 1.0 - exp(-dc * 0.0018);
          c = mix(applyFog(c, vW, cameraPosition), c * (1.0 - f), vExt.x);
          gl_FragColor = vec4(c * a, a * (1.0 - vExt.x));
        }`,
    });
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
  }

  get activeCount(): number {
    return this.liveCount;
  }

  /** Kepadatan efek 0.25 .. 1 menurut preset. */
  setBudget(v: number): void {
    this.budget = v;
  }

  scaled(n: number): number {
    return Math.max(1, Math.round(n * this.budget));
  }

  emit(p: ParticleSpec): void {
    const o = this.cursor * STRIDE;
    this.cursor = (this.cursor + 1) % this.capacity;
    const d = this.d;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = p.size;
    d[o + 4] = p.vx; d[o + 5] = p.vy; d[o + 6] = p.vz; d[o + 7] = 0;
    d[o + 8] = p.life; d[o + 9] = p.grow; d[o + 10] = p.gravity; d[o + 11] = p.drag;
    const i = o / STRIDE;
    this.col.setXYZW(i, p.r, p.g, p.b, 0);
    this.ext.setXYZW(i, p.glow, p.streak, p.round, 0);
    this.vel.setW(i, (Math.sin(this.cursor * 91.7) * 0.5 + 0.5) * 0.9999);
    d[o + 12] = p.alpha;
  }

  update(dt: number, windX: number, windZ: number): void {
    const d = this.d;
    let last = 0;
    let live = 0;
    for (let i = 0; i < this.capacity; i++) {
      const o = i * STRIDE;
      const life = d[o + 8]!;
      if (life <= 0) continue;
      const age = d[o + 7]! + dt;
      if (age >= life) {
        d[o + 8] = 0;
        this.pos.setW(i, 0);
        this.col.setW(i, 0);
        last = i + 1;
        continue;
      }
      d[o + 7] = age;
      const k = Math.exp(-d[o + 11]! * dt);
      d[o + 4] = windX + (d[o + 4]! - windX) * k;
      d[o + 5] = d[o + 5]! * k - d[o + 10]! * dt;
      d[o + 6] = windZ + (d[o + 6]! - windZ) * k;
      d[o] = d[o]! + d[o + 4]! * dt;
      d[o + 1] = d[o + 1]! + d[o + 5]! * dt;
      d[o + 2] = d[o + 2]! + d[o + 6]! * dt;
      const u = age / life;
      this.pos.setXYZW(i, d[o]!, d[o + 1]!, d[o + 2]!, d[o + 3]! + d[o + 9]! * age);
      this.vel.setXYZ(i, d[o + 4]!, d[o + 5]!, d[o + 6]!);
      this.col.setW(i, d[o + 12]! * Math.min(1, u * 9) * (1 - u) * (1 - u * 0.4));
      this.ext.setW(i, age);
      last = i + 1;
      live += 1;
    }
    this.liveCount = live;
    const prevCount = this.geo.instanceCount;
    this.geo.instanceCount = last;
    if (last === 0 && prevCount === 0) return;
    const uploadCount = Math.max(last, prevCount) * 4;
    for (const attr of [this.pos, this.vel, this.col, this.ext]) {
      attr.clearUpdateRanges();
      if (uploadCount > 0) attr.addUpdateRange(0, uploadCount);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}
