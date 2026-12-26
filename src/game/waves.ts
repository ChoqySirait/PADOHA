/** Satu sumber data ombak untuk CPU (tinggi air) dan GPU (vertex shader). */
export const WAVES = [
  // arah x, arah z, bilangan gelombang k, kecepatan sudut w, amplitudo
  [0.8, 0.6, 0.045, 0.66, 0.9],
  [-0.6, 0.8, 0.083, 0.9, 0.5],
  [0.28, -0.96, 0.17, 1.29, 0.22],
  [-0.96, -0.28, 0.31, 1.74, 0.1],
] as const;

export function waveHeight(x: number, z: number, t: number, storm = 1): number {
  let h = 0;
  for (const [dx, dz, k, w, a] of WAVES) {
    h += a * (Math.exp(Math.sin((dx * x + dz * z) * k + w * t) - 1) - 0.4658);
  }
  return h * storm;
}

const f = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const WAVE_GLSL = /* glsl */ `
float waveHeight(vec2 p, float t, float storm) {
  float h = 0.0;
${WAVES.map(([dx, dz, k, w, a]) => `  h += ${f(a)} * (exp(sin(dot(vec2(${f(dx)}, ${f(dz)}), p) * ${f(k)} + ${f(w)} * t) - 1.0) - 0.4658);`).join('\n')}
  return h * storm;
}`;
