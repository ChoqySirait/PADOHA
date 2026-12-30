import { AdditiveBlending, DoubleSide, Mesh, Quaternion, RingGeometry, Scene, ShaderMaterial, Vector3 } from 'three';
import { GATE_RADIUS, HORN_TARGET_RADIUS } from '../config/acts';
import { Session } from '../game/session';

const Z = new Vector3(0, 0, 1);

/** Pita cincin selebar 0,86..1,14 dengan uv.x = sudut dan uv.y = melintang. */
function bandGeometry(): RingGeometry {
  const g = new RingGeometry(0.86, 1.14, 160, 6);
  const p = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const col = i % 161;
    uv.setXY(i, col / 160, Math.floor(i / 161) / 6);
  }
  return g;
}

function ringMaterial(color: string, thicknessPulse = 0): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uColor: { value: color === 'gold' ? new Vector3(2.8, 1.55, 0.42) : new Vector3(2.6, 2.25, 1.65) },
      uPulse: { value: thicknessPulse },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float a = uv.x * 6.2831853;
        p.xy *= 1.0 + 0.030 * sin(a * 3.0 + uTime * 1.7) + 0.020 * sin(a * 7.0 - uTime * 2.6);
        p.z += 0.075 * sin(a * 2.0 - uTime * 1.3) + 0.035 * sin(a * 5.0 + uTime * 2.1);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAlpha, uPulse;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        // Serat angin yang berputar: tebal-tipis, terputus-putus, dengan inti terang yang merambat.
        float y = vUv.y * 2.0 - 1.0, a = vUv.x * 6.2831853, s = 0.0;
        for (int i = 0; i < 4; i++) {
          float k = float(i);
          float c = 0.62 * sin(a * (2.0 + k) + uTime * (1.1 + k * 0.5) + k * 1.9);
          float w = 9.0 + 7.0 * sin(a * (3.0 + k) - uTime * 1.5 + k);
          float gap = smoothstep(-0.75, 0.35, sin(a * (1.0 + k) - uTime * (2.4 - k * 0.4) + k * 2.7));
          s += exp(-(y - c) * (y - c) * w) * gap * (0.95 - 0.17 * k);
        }
        float spark = pow(max(0.0, sin(a * 2.0 - uTime * 3.4)), 24.0) * exp(-y * y * 9.0) * 1.8;
        float edge = smoothstep(1.0, 0.65, abs(y));
        float v = (s * 0.62 + spark) * edge * uAlpha * (0.85 + uPulse * 0.3 * sin(uTime * 5.2));
        gl_FragColor = vec4(uColor * v, v);
      }`,
  });
}

/** Gerbang cahaya Babak 1 dan penanda celah tanduk Babak 3. */
export class CampaignGates {
  private readonly gateGeo = bandGeometry();
  private readonly activeMat = ringMaterial('gold', 0.4);
  private readonly nextMat = ringMaterial('gold', 0.0);
  private readonly hornMat = ringMaterial('white', 1.0);
  private readonly gustMat = ringMaterial('white', 0.2);
  private readonly activeMesh: Mesh;
  private readonly nextMesh: Mesh;
  private readonly hornMesh: Mesh;
  private readonly gustMesh: Mesh;
  private readonly q = new Quaternion();
  private readonly toCam = new Vector3();

  constructor(private readonly scene: Scene) {
    this.activeMesh = new Mesh(this.gateGeo, this.activeMat);
    this.nextMesh = new Mesh(this.gateGeo, this.nextMat);
    this.hornMesh = new Mesh(this.gateGeo, this.hornMat);
    this.gustMesh = new Mesh(this.gateGeo, this.gustMat);
    for (const m of [this.activeMesh, this.nextMesh, this.hornMesh, this.gustMesh]) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
  }

  setWarmup(on: boolean): void {
    this.activeMesh.visible = on;
    this.activeMat.uniforms.uAlpha!.value = on ? 0.01 : 0;
  }

  update(s: Session, camPos: Vector3, dt: number): void {
    const c = s.campaign;
    const isGates = s.phase === 'playing' && c.stage === 'gates';
    const isHorn = s.phase === 'playing' && c.stage === 'hornFinale';
    const e = 1 - Math.exp(-8 * dt);

    const aTarget = isGates ? 1.0 : 0.0;
    const aVal = (this.activeMat.uniforms.uAlpha!.value as number) + (aTarget - (this.activeMat.uniforms.uAlpha!.value as number)) * e;
    this.activeMat.uniforms.uAlpha!.value = aVal;
    this.activeMat.uniforms.uTime!.value = s.time;
    this.activeMesh.visible = aVal > 0.01;
    if (this.activeMesh.visible) {
      this.activeMesh.position.copy(c.gatePos);
      this.activeMesh.quaternion.copy(this.q.setFromUnitVectors(Z, c.gateAxis));
      const pulse = 1 + Math.sin(s.time * 3.2) * 0.035;
      this.activeMesh.scale.setScalar(GATE_RADIUS * pulse);
    }

    const nTarget = isGates && c.hasNextGate ? 0.34 : 0.0;
    const nVal = (this.nextMat.uniforms.uAlpha!.value as number) + (nTarget - (this.nextMat.uniforms.uAlpha!.value as number)) * e;
    this.nextMat.uniforms.uAlpha!.value = nVal;
    this.nextMat.uniforms.uTime!.value = s.time;
    this.nextMesh.visible = nVal > 0.01;
    if (this.nextMesh.visible) {
      this.nextMesh.position.copy(c.nextGatePos);
      this.nextMesh.quaternion.copy(this.q.setFromUnitVectors(Z, c.nextGateAxis));
      this.nextMesh.scale.setScalar(GATE_RADIUS * 0.96);
    }

    const hTarget = isHorn ? 1.15 : 0.0;
    const hVal = (this.hornMat.uniforms.uAlpha!.value as number) + (hTarget - (this.hornMat.uniforms.uAlpha!.value as number)) * e;
    this.hornMat.uniforms.uAlpha!.value = hVal;
    this.hornMat.uniforms.uTime!.value = s.time;
    this.hornMesh.visible = hVal > 0.01;
    if (this.hornMesh.visible) {
      this.hornMesh.position.copy(c.hornTarget);
      this.toCam.subVectors(camPos, c.hornTarget).normalize();
      if (this.toCam.lengthSq() > 1e-4) this.hornMesh.quaternion.copy(this.q.setFromUnitVectors(Z, this.toCam));
      const pulse = 1 + Math.sin(s.time * 5.0) * 0.08;
      this.hornMesh.scale.setScalar(HORN_TARGET_RADIUS * 0.8 * pulse);
    }

    const gActive = s.skills.gustActive;
    this.gustMesh.visible = gActive;
    if (gActive) {
      const k = Math.max(0, 1 - s.skills.gustRadius / 30);
      this.gustMat.uniforms.uAlpha!.value = 0.85 * k;
      this.gustMat.uniforms.uTime!.value = s.time;
      this.gustMesh.position.copy(s.skills.gustOrigin);
      this.gustMesh.rotation.set(Math.PI / 2, 0, 0);
      this.gustMesh.scale.setScalar(Math.max(0.5, s.skills.gustRadius));
    }
  }

  dispose(): void {
    this.scene.remove(this.activeMesh, this.nextMesh, this.hornMesh, this.gustMesh);
    this.gateGeo.dispose();
    this.activeMat.dispose();
    this.nextMat.dispose();
    this.hornMat.dispose();
    this.gustMat.dispose();
  }
}
