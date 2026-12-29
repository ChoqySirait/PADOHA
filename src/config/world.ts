/** Batu karang: x, z, jari-jari dasar, tinggi, putaran. Semuanya di luar lintasan naga (jari-jari 80-112 dari 0,-150). */
export const ROCKS: readonly (readonly [number, number, number, number, number])[] = [
  [-62, 18, 9, 34, 0.4], [-78, 6, 5, 17, 2.1], [74, 2, 10, 41, 1.3], [92, 14, 5, 15, 3.6],
  [140, -96, 11, 38, 2.7], [150, -190, 8, 26, 5.1], [58, -278, 12, 46, 0.9], [-70, -276, 9, 30, 4.4],
  [-146, -178, 12, 43, 1.8], [-150, -92, 7, 22, 3.1], [14, 52, 6, 19, 5.6], [-24, -146, 8, 31, 2.2],
];

/** Pulau yang bangkit di babak penutup, di tengah lingkaran naga. */
export const ISLAND = { x: 0, z: -150, radius: 74, height: 34, depth: 52 } as const;
