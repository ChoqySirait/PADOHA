import { AdditiveBlending, DoubleSide, Mesh, Quaternion, Scene, ShaderMaterial, TorusGeometry, Vector3 } from 'three';
import { Session } from '../game/session';

const Z = new Vector3(0, 0, 1);

/** Cincin titik ikat: berdenyut saat menunggu, terisi saat dililit, menjadi tali emas saat terikat. */
export class KnotRings {
  readonly meshes: Mesh[] = [];
  private readonly geo = new TorusGeometry(1, 0.05, 10, 128);
  private readonly mats: ShaderMaterial[] = [];
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();

  constructor(private readonly scene: Scene, session: Session) {
    for (let i = 0; i < session.knots.length; i++) {
      const mat = new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
        uniforms: { uTime: { value: 0 }, uProgress: { value: 0 }, uBound: { value: 0 }, uShow: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vN, vV;
          void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uTime, uProgress, uBound, uShow; varying vec2 vUv; varying vec3 vN, vV;
          void main(){
            float f = abs(dot(normalize(vN), normalize(vV)));
            float soft = pow(f, 2.6), core = pow(f, 22.0);
            float a = vUv.x * 6.2831853, y = vUv.y * 6.2831853;
            float done = smoothstep(0.012, -0.004, vUv.x - uProgress);
            // Menunggu: helai angin tipis yang berputar dan terputus-putus.
            float wisp = smoothstep(0.0, 0.9, sin(a * 3.0 - uTime * 2.1) * 0.6 + sin(a * 5.0 + uTime * 1.3) * 0.5) * (0.35 + 0.65 * smoothstep(0.2, 1.0, sin(a * 9.0 + y * 2.0 - uTime * 3.0)));
            float wait = soft * (0.10 + wisp * 0.34) * (0.8 + 0.2 * sin(uTime * 3.4));
            float wound = (soft * 0.42 + core * 1.25) * (0.82 + 0.18 * sin(a * 26.0 + y * 2.0 - uTime * 9.0));
            float head = exp(-abs(vUv.x - uProgress) * 90.0) * step(0.02, uProgress) * soft * 2.2;
            // Terikat: tali cahaya berpilin.
            float rope = (0.35 + 0.65 * smoothstep(-0.2, 0.9, sin(a * 40.0 + y * 2.0))) * (soft * 0.55 + core * 0.7);
            float v = mix(max(wait, done * wound) + head, rope, uBound) * uShow;
            gl_FragColor = vec4(mix(vec3(1.7, 1.55, 1.25), vec3(3.3, 1.6, 0.42), max(done, uBound)) * v, v); }`,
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
