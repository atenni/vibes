// Colour maths: sRGB, HSL, OKLab and OKLCH, mixing and contrast. Colours are
// lowercase "#rrggbb" strings. Pure functions only.

export function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const part = (v) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

const toLinear = (v) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function hexToOklab(hex) {
  const [r, g, b] = Object.values(hexToRgb(hex)).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function oklabToHex({ L, a, b }) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (v) => fromLinear(Math.min(1, Math.max(0, v)));
  return rgbToHex({
    r: clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  });
}

/** { L, C, h } with L in 0–1 and h in degrees. Greys report hue 0. */
export function hexToOklch(hex) {
  const { L, a, b } = hexToOklab(hex);
  const C = Math.hypot(a, b);
  const h = C < 1e-4 ? 0 : (Math.atan2(b, a) * 180) / Math.PI;
  return { L, C, h: (h + 360) % 360 };
}

export function oklchToHex({ L, C, h }) {
  const rad = (h * Math.PI) / 180;
  return oklabToHex({ L, a: C * Math.cos(rad), b: C * Math.sin(rad) });
}

export function rgbToHsl({ r, g, b }) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s, l };
}

/** Perceptual distance (OKLab ΔE). */
export function distance(a, b) {
  const p = hexToOklab(a);
  const q = hexToOklab(b);
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
}

/** Mixes two colours in OKLab; t = 0 gives a, t = 1 gives b. */
export function mix(a, b, t) {
  const p = hexToOklab(a);
  const q = hexToOklab(b);
  return oklabToHex({
    L: p.L + (q.L - p.L) * t,
    a: p.a + (q.a - p.a) * t,
    b: p.b + (q.b - p.b) * t,
  });
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A text colour for a background: a deep or pale tint of the background's own
 * hue rather than flat black or white, whichever has more contrast.
 */
export function inkFor(hex) {
  const { C, h } = hexToOklch(hex);
  const dark = oklchToHex({ L: 0.2, C: Math.min(C * 0.5, 0.06), h });
  const light = oklchToHex({ L: 0.985, C: Math.min(C * 0.2, 0.015), h });
  const ink = contrast(hex, dark) >= contrast(hex, light) ? dark : light;
  if (contrast(hex, ink) >= 4.5) return ink;
  // Mid-tones need the full range to stay readable.
  return contrast(hex, "#000000") >= contrast(hex, "#ffffff")
    ? "#000000"
    : "#ffffff";
}

const round = (v, places = 0) => {
  const n = Math.round(v * 10 ** places) / 10 ** places;
  return Object.is(n, -0) ? 0 : n;
};

/** Display codes for a colour, in modern CSS syntax. */
export function codes(hex) {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb);
  const { L, C, h } = hexToOklch(hex);
  return {
    hex,
    rgb: `rgb(${rgb.r} ${rgb.g} ${rgb.b})`,
    hsl: `hsl(${round(hsl.h)} ${round(hsl.s * 100)}% ${round(hsl.l * 100)}%)`,
    oklch: `oklch(${round(L * 100, 1)}% ${round(C, 3)} ${round(h, 1)})`,
  };
}
