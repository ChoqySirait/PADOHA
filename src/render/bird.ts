import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { SharedUniforms } from './atmosphere';
import { PadohaDragon } from './dragon';

const RIBBON_SEGMENTS = 200;

const BIRD_VERT = /* glsl */ `
uniform float uFlap;
varying vec3 vW;
varying float vT;
void main() {
  vec3 p = position;
  float s = abs(p.x);
  float a = uFlap * (0.35 + s * 0.32);
  if (s > 0.12) { p.y += sin(a) * (s - 0.12); }
  vT = s;
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const BIRD_FRAG = /* glsl */ `
varying vec3 vW;
varying float vT;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  float l = 0.55 + 0.45 * abs(n.y);
  gl_FragColor = vec4(mix(vec3(1.15, 0.78, 0.42), vec3(2.0, 0.9, 0.22), smoothstep(0.6, 2.6, vT)) * l, 1.0);
}`;

function buildBirdGeometry(): BufferGeometry {
  const v: number[] = [];
  const tri = (...pts: readonly (readonly [number, number, number])[]): void => {
    for (const q of pts) v.push(q[0], q[1], q[2]);
  };
  const nose = [0, 0, -1.05] as const;
  const top = [0, 0.27, -0.3] as const;
  const bot = [0, -0.23, -0.2] as const;
  const back = [0, 0.05, 0.85] as const;
  for (const s of [-1, 1]) {
    const side = [s * 0.25, 0, -0.25] as const;
    tri(nose, side, top);
    tri(nose, bot, side);
    tri(top, side, back);
    tri(bot, back, side);
    const r0 = [s * 0.16, 0.08, -0.55] as const;
    const r1 = [s * 0.16, 0.05, 0.25] as const;
    const m0 = [s * 1.15, 0.2, -0.72] as const;
    const m1 = [s * 1.05, 0.14, 0.06] as const;
    const e0 = [s * 2.0, 0.17, -0.2] as const;
    const tip = [s * 2.75, 0.06, 0.85] as const;
    tri(r0, m0, r1);
    tri(m0, m1, r1);
    tri(m0, e0, m1);
    tri(e0, tip, m1);
    tri([0, 0.05, 0.6], [s * 0.2, 0.03, 0.95], [s * 0.62, 0, 2.35]);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return geo;
}

export class SwallowAndRibbon {
  readonly position = new Vector3();
  readonly forward = new Vector3(0, 0, -1);
  readonly up = new Vector3(0, 1, 0);
  readonly uBird = { value: new Vector3() };

  private readonly birdGeo: BufferGeometry;
  private readonly birdMat: ShaderMaterial;
  private readonly birdMesh: Mesh;

  private readonly ribbonGeo: BufferGeometry;
  private readonly ribbonMat: ShaderMaterial;
  private readonly ribbonMesh: Mesh;
  private readonly ribbonPos: Float32Array;
  private readonly ribbonPosAttr: BufferAttribute;

  private readonly p = new Vector3();
  private readonly q = new Vector3();
  private readonly center = new Vector3();
  private readonly tmpUp = new Vector3();
  private readonly side = new Vector3();
  private readonly mat = new Matrix4();
  private readonly quat = new Quaternion();

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    this.birdGeo = buildBirdGeometry();
    this.birdMat = new ShaderMaterial({
      uniforms: { ...shared, uFlap: { value: 0 } },
      side: DoubleSide,
      vertexShader: BIRD_VERT,
      fragmentShader: BIRD_FRAG,
    });
    this.birdMesh = new Mesh(this.birdGeo, this.birdMat);
    this.birdMesh.frustumCulled = false;
    this.scene.add(this.birdMesh);

    this.ribbonPos = new Float32Array(RIBBON_SEGMENTS * 6);
    const ribT = new Float32Array(RIBBON_SEGMENTS * 2);
    const idx: number[] = [];
    for (let i = 0; i < RIBBON_SEGMENTS; i++) {
      ribT[i * 2] = i / (RIBBON_SEGMENTS - 1);
      ribT[i * 2 + 1] = i / (RIBBON_SEGMENTS - 1);
      if (i < RIBBON_SEGMENTS - 1) {
        idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
    }
    this.ribbonGeo = new BufferGeometry();
    this.ribbonPosAttr = new BufferAttribute(this.ribbonPos, 3);
    this.ribbonGeo.setAttribute('position', this.ribbonPosAttr);
    this.ribbonGeo.setAttribute('t', new BufferAttribute(ribT, 1));
    this.ribbonGeo.setIndex(idx);

    this.ribbonMat = new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: 'attribute float t; varying float vT; void main(){ vT = t; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vT; void main(){ gl_FragColor = vec4(mix(vec3(0.9, 0.22, 0.03), vec3(2.6, 1.25, 0.34), vT), pow(vT, 0.7)); }',
    });
    this.ribbonMesh = new Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.scene.add(this.ribbonMesh);
  }

  update(t: number, dragon: PadohaDragon): void {
    const lead = 6.0 + t * 1.7;
    const wrap = (lead % (Math.PI * 2)) + Math.PI * 2;
    for (let i = 0; i < RIBBON_SEGMENTS; i++) {
      const a = wrap - (1 - i / (RIBBON_SEGMENTS - 1)) * 7.6;
      dragon.sampleBindLoop(a, this.p, this.center);
      dragon.sampleBindLoop(a + 0.01, this.q, this.center);
      const w = 0.05 + 0.4 * (i / RIBBON_SEGMENTS);
      this.tmpUp.subVectors(this.p, this.center).normalize();
      this.side.subVectors(this.q, this.p).normalize().cross(this.tmpUp).multiplyScalar(w);
      const o = i * 6;
      this.ribbonPos[o] = this.p.x - this.side.x;
      this.ribbonPos[o + 1] = this.p.y - this.side.y;
      this.ribbonPos[o + 2] = this.p.z - this.side.z;
      this.ribbonPos[o + 3] = this.p.x + this.side.x;
      this.ribbonPos[o + 4] = this.p.y + this.side.y;
      this.ribbonPos[o + 5] = this.p.z + this.side.z;
    }
    this.ribbonPosAttr.needsUpdate = true;

    dragon.sampleBindLoop(wrap + 0.08, this.p, this.center);
    dragon.sampleBindLoop(wrap + 0.14, this.q, this.center);
    this.up.subVectors(this.p, this.center).normalize();
    this.forward.subVectors(this.q, this.p).normalize();

    this.position.copy(this.p);
    this.birdMesh.position.copy(this.p);
    this.mat.lookAt(this.p, this.q, this.up);
    this.quat.setFromRotationMatrix(this.mat);
    this.birdMesh.quaternion.copy(this.quat);
    this.birdMesh.scale.setScalar(1.45);
    this.uBird.value.copy(this.p);
    this.birdMat.uniforms.uFlap!.value = Math.sin(t * 14) * 0.8;
  }

  dispose(): void {
    this.scene.remove(this.birdMesh);
    this.scene.remove(this.ribbonMesh);
    this.birdGeo.dispose();
    this.birdMat.dispose();
    this.ribbonGeo.dispose();
    this.ribbonMat.dispose();
  }
}
