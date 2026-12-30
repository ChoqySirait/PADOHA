import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, Scene, ShaderMaterial, Vector3 } from 'three';

/** Pita cahaya berserat yang selalu menghadap kamera dan mengikuti jejak terbang sebenarnya. */
export class LightTrail {
  readonly mesh: Mesh;
  private readonly geo = new BufferGeometry();
  private readonly mat: ShaderMaterial;
  private readonly data: Float32Array;
  private readonly uv: Float32Array;
  private readonly path: Vector3[];
  private readonly side = new Vector3();
  private readonly view = new Vector3();
  private clock = 0;

  constructor(private readonly scene: Scene, private readonly count: number, head: Vector3, tail: Vector3) {
    this.data = new Float32Array(count * 6);
    this.path = Array.from({ length: count }, () => new Vector3());
    const uv = new Float32Array(count * 6);
    const idx: number[] = [];
    for (let i = 0; i < count; i++) {
      uv.set([i / (count - 1), -1, 1, i / (count - 1), 1, 1], i * 6);
      if (i < count - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.geo.setAttribute('position', new BufferAttribute(this.data, 3));
    this.geo.setAttribute('aUv', new BufferAttribute(uv, 3));
    this.uv = uv;
    this.geo.setIndex(idx);
    this.mat = new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uHead: { value: head }, uTail: { value: tail } },
      vertexShader: 'attribute vec3 aUv; varying vec3 vUv; void main(){ vUv = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uPower, uTime; uniform vec3 uHead, uTail; varying vec3 vUv;
        void main(){
          float t = vUv.x, y = vUv.y;
          float a = 0.0;
          for (int i = 0; i < 3; i++) {
            float k = float(i);
            float c = sin(t * (9.0 + k * 5.0) - uTime * (2.2 + k * 0.7) + k * 2.1) * (0.12 + 0.42 * t);
            float d = (y - c) * (7.0 - k * 1.2);
            a += exp(-d * d) * (0.62 - 0.14 * k) * (0.75 + 0.25 * sin(t * 60.0 + k * 9.0 - uTime * 5.0));
          }
          a += exp(-y * y * 5.0) * 0.16;
          a *= pow(1.0 - t, 1.5) * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.7, abs(y));
          gl_FragColor = vec4(mix(uHead, uTail, t) * uPower, a * vUv.z);
        }`,
    });
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  reset(p: Vector3): void {
    for (const q of this.path) q.copy(p);
  }

  update(dt: number, time: number, head: Vector3, camera: Vector3, width: number, power: number): void {
    this.clock += dt;
    while (this.clock > 1 / 50) {
      this.clock -= 1 / 50;
      const last = this.path.pop()!;
      this.path.unshift(last.copy(head));
    }
    this.path[0]!.copy(head);
    const u = this.mat.uniforms;
    u.uTime!.value = time;
    u.uPower!.value += (power - u.uPower!.value) * (1 - Math.exp(-6 * dt));
    this.mesh.visible = u.uPower!.value > 0.01;
    if (!this.mesh.visible) return;
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const a = this.path[Math.max(0, i - 1)]!;
      const p = this.path[i]!;
      const b = this.path[Math.min(n - 1, i + 1)]!;
      this.view.subVectors(camera, p);
      const far = this.view.length();
      this.side.subVectors(b, a);
      const run = this.side.length();
      this.side.cross(this.view);
      // Pita yang dilihat memanjang atau sangat dekat kamera menipis, supaya tidak menjadi tongkat terang.
      const facing = run > 1e-4 && far > 1e-3 ? this.side.length() / (run * far) : 0;
      this.uv[i * 6 + 2] = this.uv[i * 6 + 5] = Math.min(1, 0.16 + facing * 1.1) * Math.max(0, Math.min(1, (far - 2.5) / 5));
      if (this.side.lengthSq() < 1e-8) this.side.set(1, 0, 0);
      this.side.normalize().multiplyScalar(width * (0.35 + 0.65 * Math.min(1, i / 14)));
      const o = i * 6;
      this.data[o] = p.x - this.side.x;
      this.data[o + 1] = p.y - this.side.y;
      this.data[o + 2] = p.z - this.side.z;
      this.data[o + 3] = p.x + this.side.x;
      this.data[o + 4] = p.y + this.side.y;
      this.data[o + 5] = p.z + this.side.z;
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.aUv!.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}
