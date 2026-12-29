import { AdditiveBlending, DoubleSide, Mesh, Quaternion, Scene, ShaderMaterial, TorusGeometry, Vector3 } from 'three';
import { Session } from '../game/session';

const Z = new Vector3(0, 0, 1);

/** Cincin titik ikat: berdenyut saat menunggu, terisi saat dililit, menjadi tali emas saat terikat. */
export class KnotRings {
  readonly meshes: Mesh[] = [];
  private readonly geo = new TorusGeometry(1, 0.022, 8, 96);
  private readonly mats: ShaderMaterial[] = [];
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();

  constructor(private readonly scene: Scene, session: Session) {
    for (let i = 0; i < session.knots.length; i++) {
      const mat = new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
        uniforms: { uTime: { value: 0 }, uProgress: { value: 0 }, uBound: { value: 0 }, uShow: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime, uProgress, uBound, uShow; varying vec2 vUv;
          void main(){ float done = step(vUv.x, uProgress); float dash = smoothstep(0.35, 0.5, abs(fract(vUv.x * 36.0 - uTime * 0.6) - 0.5) * 2.0);
          float twist = 0.6 + 0.4 * sin(vUv.x * 190.0 + vUv.y * 6.283);
          float wait = dash * (0.45 + 0.25 * sin(uTime * 4.0));
          float a = mix(max(wait, done * 1.3), twist, uBound) * uShow;
          gl_FragColor = vec4(mix(vec3(1.9, 1.45, 0.95), vec3(3.4, 1.7, 0.45), max(done, uBound)) * a, a); }`,
      });
      const mesh = new Mesh(this.geo, mat);
      mesh.frustumCulled = false;
      this.mats.push(mat);
      this.meshes.push(mesh);
      scene.add(mesh);
    }
  }

  update(s: Session, dt: number, alpha = 1): void {
    const playing = s.phase !== 'idle';
    s.knots.forEach((k, i) => {
      const mesh = this.meshes[i]!;
      const u = this.mats[i]!.uniforms;
      const e = 1 - Math.exp(-5 * dt);
      u.uTime!.value = s.time;
      u.uProgress!.value = k.progress;
      u.uBound!.value += ((k.enabled && k.bound ? 1 : 0) - u.uBound!.value) * e;
      u.uShow!.value += ((playing && k.enabled && (k.active || k.bound) ? 1 : 0) - u.uShow!.value) * e;
      this.pos.lerpVectors(k.last, k.center, alpha);
      mesh.position.copy(this.pos);
      mesh.quaternion.copy(this.q.setFromUnitVectors(Z, k.axis));
      const wide = k.radius + 3.6 - 1.2 * k.progress;
      const r = wide + (k.radius * 1.1 - wide) * u.uBound!.value;
      mesh.scale.set(r, r, r * (1 + 2.5 * u.uBound!.value));
      mesh.visible = u.uShow!.value > 0.01;
    });
  }

  dispose(): void {
    for (const m of this.meshes) this.scene.remove(m);
    for (const m of this.mats) m.dispose();
    this.geo.dispose();
  }
}
