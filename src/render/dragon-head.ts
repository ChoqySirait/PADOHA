import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  IcosahedronGeometry,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

function glowMaterial(r: number, g: number, b: number): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `void main(){ gl_FragColor = vec4(${r.toFixed(2)}, ${g.toFixed(2)}, ${b.toFixed(2)}, 1.0); }`,
  });
}

export interface DragonHeadResources {
  readonly mesh: Mesh;
  readonly geometries: BufferGeometry[];
  readonly materials: ShaderMaterial[];
}

export function buildDragonHead(headMat: ShaderMaterial): DragonHeadResources {
  const geometries: BufferGeometry[] = [];
  const materials: ShaderMaterial[] = [];

  const g = new IcosahedronGeometry(1, 24);
  const p = g.attributes.position as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const f = Math.max(0, -v.z);
    const w = 1 - f * 0.52;
    const brow = Math.exp(-((v.z + 0.12) ** 2) * 14 - (Math.abs(v.x) - 0.55) ** 2 * 16) * Math.max(0, v.y) * 0.5;
    const nostril = Math.exp(-((v.z + 0.9) ** 2) * 40) * Math.max(0, v.y) * 0.35;
    p.setXYZ(
      i,
      v.x * w * 3.9,
      (v.y * (1 - f * 0.3) + brow + nostril) * (v.y > 0 ? 3.9 : 1.9),
      v.z * (v.z < 0 ? 8.6 : 5.6),
    );
  }
  g.computeVertexNormals();
  geometries.push(g);
  const head = new Mesh(g, headMat);

  const jawGeo = new SphereGeometry(1, 24, 16).scale(2.3, 1.15, 6.4).translate(0, -0.6, -3.9);
  geometries.push(jawGeo);
  const jaw = new Mesh(jawGeo, headMat);
  jaw.position.set(0, -1.7, 2.2);
  jaw.rotation.x = -0.36;
  head.add(jaw);

  const eyeMat = glowMaterial(7, 2.4, 0.4);
  const mawMat = glowMaterial(3.4, 0.7, 0.09);
  materials.push(eyeMat, mawMat);

  const hornSpecs: readonly (readonly [number, number, number, number, number])[] = [
    [9, 1.05, 0.42, 1.9, 1.6],
    [5.5, 1.25, 0.95, 0.8, 2.2],
    [3.4, 1.35, 1.4, -0.4, 2.0],
  ];
  for (const sx of [-1, 1]) {
    for (const [l, rx, rz, y, z] of hornSpecs) {
      const hg = new ConeGeometry(0.62 * (l / 9) + 0.18, l, 8, 14).translate(0, l / 2, 0);
      const hp = hg.attributes.position as BufferAttribute;
      for (let i = 0; i < hp.count; i++) {
        const y0 = hp.getY(i) / l;
        hp.setZ(i, hp.getZ(i) - y0 * y0 * l * 0.32);
      }
      hg.computeVertexNormals();
      geometries.push(hg);
      const horn = new Mesh(hg, headMat);
      horn.position.set(sx * 1.9, y, z);
      horn.rotation.set(rx, 0, -sx * rz);
      head.add(horn);
    }
    const eyeGeo = new SphereGeometry(0.42, 12, 10).scale(0.6, 0.62, 1.25);
    geometries.push(eyeGeo);
    const eye = new Mesh(eyeGeo, eyeMat);
    eye.position.set(sx * 2.42, 1.15, -2.7);
    eye.rotation.z = sx * 0.3;
    head.add(eye);

    for (let k = 0; k < 6; k++) {
      const fangGeo = new ConeGeometry(0.17, 0.95 - k * 0.09, 6);
      geometries.push(fangGeo);
      const fang = new Mesh(fangGeo, headMat);
      fang.position.set(sx * (1.15 + k * 0.17), -1.0, -6.6 + k * 0.95);
      fang.rotation.x = Math.PI;
      head.add(fang);
    }
  }

  const mawGeo = new SphereGeometry(1, 16, 12).scale(1.5, 1.0, 3.3);
  geometries.push(mawGeo);
  const maw = new Mesh(mawGeo, mawMat);
  maw.position.set(0, -1.75, -1.6);
  maw.rotation.x = -0.2;
  head.add(maw);

  head.scale.setScalar(1.12);
  return { mesh: head, geometries, materials };
}
