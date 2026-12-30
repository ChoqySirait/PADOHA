/** Batu karang: x, z, jari-jari dasar, tinggi, putaran. Semuanya di luar lintasan naga (jari-jari 80-112 dari 0,-150). */
export const ROCKS: readonly (readonly [number, number, number, number, number])[] = [
  [-62, 18, 9, 34, 0.4], [-78, 6, 5, 17, 2.1], [74, 2, 10, 41, 1.3], [92, 14, 5, 15, 3.6],
  [140, -96, 11, 38, 2.7], [150, -190, 8, 26, 5.1], [58, -278, 12, 46, 0.9], [-70, -276, 9, 30, 4.4],
  [-146, -178, 12, 43, 1.8], [-150, -92, 7, 22, 3.1], [14, 52, 6, 19, 5.6], [-24, -146, 8, 31, 2.2],
];

/**
 * Gerbang batu alam di jalur terbang pertama: titik tengah x, y, z, dan jari-jari batu.
 * Dipakai gambar (batu.ts) dan tabrakan (world-physics.ts), jadi keduanya selalu cocok.
 */
export const ARCH: readonly (readonly [number, number, number, number])[] = [
  [-49, -4, -19, 10.5], [-47, 8, -20, 9.2], [-44, 19, -20, 8.0], [-38, 29, -21, 6.9], [-28, 36.5, -21, 5.8], [-16, 40, -20, 5.0],
  [-4, 39, -20, 5.2], [6, 34.5, -19, 6.0], [13.5, 26, -19, 6.7], [18, 15, -20, 7.5], [20.5, 4, -20, 8.6], [21, -5, -20, 9.6],
];

/** Pulau yang bangkit di babak penutup, di tengah lingkaran naga. */
export const ISLAND = { x: 0, z: -150, radius: 74, height: 34, depth: 52 } as const;

/** Perahu di danau: x, z, arah hadap. */
export const BOATS: readonly (readonly [number, number, number])[] = [
  [-118, -34, 0.5], [-104, -62, 0.9], [128, 26, -0.7], [116, 58, -0.4], [30, 78, 0.2], [-60, 86, 2.4], [138, -150, 1.9],
];
