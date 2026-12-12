// Integer value noise for map generation.
//
// Design note: pure randomness per tile looks like television static. Real
// landscapes are *coherent*: forests and dry patches come in blobs. "Value
// noise" gives coherence cheaply. Pick random values on a coarse grid, then
// blend smoothly between them. Larger grid spacing gives bigger blobs;
// adding a finer layer on top (an "octave") breaks up the blob edges.
// Perlin and simplex noise are smoother refinements of the same idea.
//
// Everything here is integer maths and hashing, with no state, so it's
// deterministic and safe for the simulation (see sim/fixed.mjs).

/** Hashes integer coordinates and a seed to 0..255. */
export function hash2(x, y, seed) {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) & 255;
}

/**
 * Value noise at integer point (x, y) with grid spacing `scale`. Returns
 * 0..255. Uses bilinear interpolation, all in integers.
 */
export function valueNoise(x, y, scale, seed) {
  const gx = Math.floor(x / scale);
  const gy = Math.floor(y / scale);
  const fx = x - gx * scale;
  const fy = y - gy * scale;
  const a = hash2(gx, gy, seed);
  const b = hash2(gx + 1, gy, seed);
  const c = hash2(gx, gy + 1, seed);
  const d = hash2(gx + 1, gy + 1, seed);
  const top = a * (scale - fx) + b * fx;
  const bottom = c * (scale - fx) + d * fx;
  return Math.floor((top * (scale - fy) + bottom * fy) / (scale * scale));
}

/** Two octaves: broad shapes plus finer detail, weighted 3:1. Returns 0..255. */
export function fractalNoise(x, y, scale, seed) {
  const broad = valueNoise(x, y, scale, seed);
  const fine = valueNoise(x, y, Math.max(1, scale >> 1), seed ^ 0x9e3779b9);
  return (broad * 3 + fine) >> 2;
}
