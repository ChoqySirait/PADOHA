import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Scene, ShaderMaterial } from 'three';
import { createRng } from '../core/rng';
import { ATMOSPHERE_GLSL, SharedUniforms } from './atmosphere';

const COUNT = 3200;
const BOX = 70;

/** Hujan: garis-garis dalam kotak yang berputar mengikuti kamera, seluruh geraknya di vertex shader. */
export class Rain {
  readonly mesh: Mesh;
  private readonly geo = new InstancedBufferGeometry();
  private readonly mat: ShaderMaterial;
  private budget = 1;

  constructor(private readonly scene: Scene, shared: SharedUniforms) {
    const quad = new PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.attributes.position!);
    const rng = createRng(41);
    const seed = new Float32Array(COUNT * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rng();
    this.geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    this.mat = new ShaderMaterial({
      uniforms: { ...shared, uAmount: { value: 0 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        varying float vA; varying vec2 vQ;
        void main() {
          vec3 dir = normalize(vec3(0.22, -1.0, 0.10));
          float speed = 62.0 + aSeed.w * 22.0;
          vec3 p = aSeed.xyz * ${BOX.toFixed(1)} + dir * speed * uTime;
          vec3 c = cameraPosition;
          p = mod(p - c + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + c;
          vec3 toCam = normalize(c - p);
          vec3 side = normalize(cross(dir, toCam));
          float d = distance(c, p);
          float len = 1.5 + aSeed.w * 1.3;
          vec3 w = p + dir * position.y * len + side * position.x * (0.011 + d * 0.0011);
          vA = smoothstep(${(BOX / 2).toFixed(1)}, 14.0, d) * smoothstep(1.2, 4.0, d) * step(0.0, w.y + 1.0);
          vQ = position.xy * 2.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${ATMOSPHERE_GLSL}
        uniform float uAmount;
        varying float vA; varying vec2 vQ;
        void main() {
          float a = vA * uAmount * (1.0 - abs(vQ.x)) * (1.0 - vQ.y * vQ.y);
          vec3 c = uAmbTint * vec3(0.30, 0.36, 0.42) + vec3(1.2, 1.35, 1.7) * uFlash + uHorizon * 0.35;
          gl_FragColor = vec4(c * a * 0.95, a);
        }`,
    });
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  setBudget(v: number): void {
    this.budget = v;
  }

  update(amount: number): void {
    this.mat.uniforms.uAmount!.value = Math.min(1, amount * 1.4);
    this.geo.instanceCount = Math.round(COUNT * this.budget * Math.min(1, amount));
    this.mesh.visible = amount > 0.01;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}
