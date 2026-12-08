// Palette extraction from image pixels: k-means clustering in OKLab, seeded
// with k-means++. Pure; the browser hands over RGBA bytes from a canvas.

import { hexToOklch, oklabToRgb, rgbToHex, rgbToOklab } from "./colour.mjs";

const MAX_SAMPLES = 6000;

/** Opaque pixels as OKLab points, evenly subsampled to keep it fast. */
export function samplePixels(rgba, maxSamples = MAX_SAMPLES) {
  const total = Math.floor(rgba.length / 4);
  const step = Math.max(1, Math.floor(total / maxSamples));
  const points = [];
  for (let i = 0; i < total; i += step) {
    const o = i * 4;
    if (rgba[o + 3] < 128) continue;
    points.push(rgbToOklab({ r: rgba[o], g: rgba[o + 1], b: rgba[o + 2] }));
  }
  return points;
}

const distanceSq = (p, q) =>
  (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;

function nearest(point, centres) {
  let best = 0;
  let bestDistance = Infinity;
  centres.forEach((centre, i) => {
    const d = distanceSq(point, centre);
    if (d < bestDistance) [best, bestDistance] = [i, d];
  });
  return best;
}

function seedCentres(points, k, random) {
  const centres = [points[Math.floor(random() * points.length)]];
  while (centres.length < k) {
    const weights = points.map((p) =>
      Math.min(...centres.map((c) => distanceSq(p, c))),
    );
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total === 0) break; // Fewer distinct colours than k.
    let target = random() * total;
    let index = 0;
    while (target > weights[index]) target -= weights[index++];
    centres.push(points[Math.min(index, points.length - 1)]);
  }
  return centres;
}

/**
 * Finds `count` representative colours in RGBA pixel data.
 * Returns hex colours sorted from dark to light. Images with fewer distinct
 * colours than `count` return fewer colours.
 *
 * @param {Uint8ClampedArray|number[]} rgba
 * @param {number} count
 * @param {() => number} [random]
 * @returns {string[]}
 */
export function extractPalette(rgba, count, random = Math.random) {
  const points = samplePixels(rgba);
  if (points.length === 0) return [];
  let centres = seedCentres(points, count, random);

  for (let iteration = 0; iteration < 16; iteration++) {
    const sums = centres.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
    for (const p of points) {
      const s = sums[nearest(p, centres)];
      s.L += p.L;
      s.a += p.a;
      s.b += p.b;
      s.n++;
    }
    const next = sums.map((s, i) =>
      s.n ? { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n } : centres[i],
    );
    const moved = Math.max(...next.map((c, i) => distanceSq(c, centres[i])));
    centres = next;
    if (moved < 1e-7) break;
  }

  // Snap each centre to the closest real pixel: averages of a cluster drift
  // towards grey, but a colour that is actually in the image looks right.
  const snapped = centres.map((centre) => {
    let best = centre;
    let bestDistance = Infinity;
    for (const p of points) {
      const d = distanceSq(p, centre);
      if (d < bestDistance) [best, bestDistance] = [p, d];
    }
    return best;
  });
  const hexes = [...new Set(snapped.map((c) => rgbToHex(oklabToRgb(c))))];
  return hexes.sort((x, y) => hexToOklch(x).L - hexToOklch(y).L);
}
