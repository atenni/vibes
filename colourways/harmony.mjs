// Palette generation from colour-theory harmonies. Hues are placed in OKLCH,
// where equal hue steps look like equal steps, unlike HSL. Pure functions; the
// random source is injected so tests can be repeatable.

import {
  hexToOklab,
  hexToOklch,
  oklchToHex,
  rgbToHex,
  oklabToRgb,
} from "./colour.mjs";

export const MIN_COLOURS = 2;
export const MAX_COLOURS = 10;
export const DEFAULT_COLOURS = 5;

// Hue offsets in degrees from the base colour.
export const METHODS = [
  { id: "auto", label: "Auto", offsets: null },
  { id: "monochromatic", label: "Monochromatic", offsets: [0] },
  { id: "analogous", label: "Analogous", offsets: [0, -30, 30, -60, 60] },
  { id: "complementary", label: "Complementary", offsets: [0, 180] },
  { id: "split", label: "Split complementary", offsets: [0, 150, 210] },
  { id: "triadic", label: "Triadic", offsets: [0, 120, 240] },
  { id: "tetradic", label: "Tetradic", offsets: [0, 60, 180, 240] },
  { id: "square", label: "Square", offsets: [0, 90, 180, 270] },
];

const byId = new Map(METHODS.map((m) => [m.id, m]));

/** A small seeded PRNG (mulberry32) returning floats in [0, 1). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (random, min, max) => min + random() * (max - min);
const wrapHue = (h) => ((h % 360) + 360) % 360;

/** A pleasant random starting colour: not too grey, dark or washed out. */
export function randomBase(random = Math.random) {
  return oklchToHex({
    L: between(random, 0.45, 0.8),
    C: between(random, 0.08, 0.18),
    h: between(random, 0, 360),
  });
}

/** Perceptual distance between two hex colours (OKLab ΔE). */
export function distance(a, b) {
  const p = hexToOklab(a);
  const q = hexToOklab(b);
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
}

function shuffle(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Moods keep a palette cohesive: every colour shares a lightness range and a
 * chroma scale, so a palette is "all pastel" or "all muted" rather than a mix.
 */
export const MOODS = [
  { id: "balanced", lightness: [0.3, 0.93], chroma: 1, weight: 4 },
  { id: "muted", lightness: [0.35, 0.88], chroma: 0.55, weight: 3 },
  { id: "vivid", lightness: [0.45, 0.85], chroma: 1.6, weight: 2 },
  { id: "pastel", lightness: [0.78, 0.95], chroma: 0.55, weight: 2 },
  { id: "deep", lightness: [0.22, 0.6], chroma: 1, weight: 2 },
];

function pickMood(random) {
  const total = MOODS.reduce((sum, m) => sum + m.weight, 0);
  let target = random() * total;
  return MOODS.find((m) => (target -= m.weight) < 0) ?? MOODS[0];
}

/** Lightness targets spread evenly across the mood's range. */
function lightnessSteps(count, [low, high], random) {
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    return low + t * (high - low) + between(random, -0.025, 0.025);
  });
}

/** A colour on a given hue with a chroma that suits its lightness. */
function colourAt(hue, L, chroma, random) {
  // Very light and very dark colours can hold less chroma; ease off at the ends.
  const taper = Math.max(0.25, 1 - Math.abs(L - 0.62) * 1.1);
  const C = Math.max(0.005, chroma * taper * between(random, 0.85, 1.1));
  return oklchToHex({ L, C, h: hue });
}

/**
 * Generates a palette of `count` colours. Locked slots keep their colours;
 * the first locked colour (or `base`, or a random colour) anchors the harmony.
 *
 * @param {object} options
 * @param {number} options.count
 * @param {string} [options.method] One of METHODS' ids.
 * @param {(string|null)[]} [options.locked] Hex per slot, null when unlocked.
 * @param {string} [options.base] Base colour when nothing is locked.
 * @param {() => number} [options.random]
 * @returns {{ colours: string[], method: string }}
 */
export function generatePalette({
  count = DEFAULT_COLOURS,
  method = "auto",
  locked = [],
  base,
  random = Math.random,
} = {}) {
  count = Math.min(MAX_COLOURS, Math.max(MIN_COLOURS, Math.round(count)));
  const locks = Array.from({ length: count }, (_, i) => locked[i] ?? null);

  let chosen = byId.get(method) ?? byId.get("auto");
  if (chosen.id === "auto") {
    const options = METHODS.filter((m) => m.offsets);
    chosen = options[Math.floor(random() * options.length)];
  }

  const anchor = locks.find(Boolean) ?? base ?? randomBase(random);
  const { h: baseHue, C: anchorChroma } = hexToOklch(anchor);
  const monochrome = chosen.id === "monochromatic";
  const mood = pickMood(random);
  // Greys have no meaningful hue; give the harmony some colour to work with.
  const chroma = Math.min(0.3, Math.max(anchorChroma, 0.07) * mood.chroma);

  const free = locks.flatMap((hex, i) => (hex ? [] : [i]));
  // Each harmony hue appears at least once before any repeats.
  const hues = Array.from({ length: free.length }, (_, i) => {
    const offsets = chosen.offsets;
    // The anchor's own hue is already present when a colour is locked.
    const start = locks.some(Boolean) && offsets.length > 1 ? 1 : 0;
    const offset = offsets[(start + i) % offsets.length];
    return wrapHue(baseHue + offset + between(random, -8, 8));
  });
  const lightness = shuffle(
    lightnessSteps(free.length, mood.lightness, random),
    random,
  );

  const colours = [...locks];
  free.forEach((slot, i) => {
    const existing = colours.filter(Boolean);
    let best = null;
    let bestGap = -1;
    // Try a few candidates and keep the one most distinct from the rest.
    for (let attempt = 0; attempt < 6; attempt++) {
      const L = lightness[i] + (attempt ? between(random, -0.08, 0.08) : 0);
      const candidate = colourAt(
        hues[i],
        Math.min(0.97, Math.max(0.18, L)),
        chroma,
        random,
      );
      const gap = Math.min(
        Infinity,
        ...existing.map((c) => distance(c, candidate)),
      );
      if (gap > bestGap) [best, bestGap] = [candidate, gap];
      if (gap >= 0.08) break;
    }
    colours[slot] = best;
  });

  // Monochromatic palettes read best as a ramp, unless the user pinned colours.
  if (monochrome && !locks.some(Boolean)) {
    colours.sort((a, b) => hexToOklch(a).L - hexToOklch(b).L);
  }
  return { colours, method: chosen.id };
}

/** The OKLab midpoint of two colours, used when inserting between them. */
export function mix(a, b, t = 0.5) {
  const p = hexToOklab(a);
  const q = hexToOklab(b);
  return rgbToHex(
    oklabToRgb({
      L: p.L + (q.L - p.L) * t,
      a: p.a + (q.a - p.a) * t,
      b: p.b + (q.b - p.b) * t,
    }),
  );
}
