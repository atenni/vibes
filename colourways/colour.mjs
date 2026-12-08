// Colour conversions. Colours travel through the app as lowercase "#rrggbb"
// strings; everything else is derived on demand. Pure functions only.
//
// rgb: { r, g, b } in 0–255 (may be fractional mid-conversion)
// oklab: { L, a, b } with L in 0–1
// oklch: { L, C, h } with L in 0–1 and h in degrees 0–360

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHex(value) {
  return typeof value === "string" && HEX.test(value.trim());
}

/** Normalises "#ABC", "abc" or "#aabbcc" to "#aabbcc", or returns null. */
export function normaliseHex(value) {
  const match = typeof value === "string" && value.trim().match(HEX);
  if (!match) return null;
  let digits = match[1].toLowerCase();
  if (digits.length === 3) digits = [...digits].map((d) => d + d).join("");
  return `#${digits}`;
}

export function hexToRgb(hex) {
  const normal = normaliseHex(hex);
  if (!normal) throw new TypeError(`Not a hex colour: ${hex}`);
  const n = Number.parseInt(normal.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const part = (v) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

// --- HSL and HSB (HSV) ---------------------------------------------------

function hueOf(r, g, b, max, delta) {
  if (delta === 0) return 0;
  let h;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  return (h * 60 + 360) % 360;
}

/** Returns { h, s, l } with h in degrees and s, l in 0–1. */
export function rgbToHsl({ r, g, b }) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h: hueOf(r, g, b, max, delta), s, l };
}

export function hslToRgb({ h, s, l }) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/** Returns { h, s, b } (hue, saturation, brightness) with s, b in 0–1. */
export function rgbToHsb({ r, g, b }) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  return {
    h: hueOf(r, g, b, max, delta),
    s: max === 0 ? 0 : delta / max,
    b: max,
  };
}

/** Naive device CMYK, as most palette tools show it. Values in 0–1. */
export function rgbToCmyk({ r, g, b }) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const k = 1 - Math.max(r, g, b);
  if (k === 1) return { c: 0, m: 0, y: 0, k: 1 };
  return {
    c: (1 - r - k) / (1 - k),
    m: (1 - g - k) / (1 - k),
    y: (1 - b - k) / (1 - k),
    k,
  };
}

// --- Linear light, CIELAB and OKLab ---------------------------------------

const toLinear = (v) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** CIELAB relative to D50, matching CSS lab(). */
export function rgbToLab(rgb) {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map(toLinear);
  // sRGB → XYZ (D50, Bradford-adapted), as in CSS Color 4.
  const x = 0.4360747 * r + 0.3850649 * g + 0.1430804 * b;
  const y = 0.2225045 * r + 0.7168786 * g + 0.0606169 * b;
  const z = 0.0139322 * r + 0.0971045 * g + 0.7141733 * b;
  const white = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];
  const f = (t) =>
    t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116;
  const [fx, fy, fz] = [x / white[0], y / white[1], z / white[2]].map(f);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

export function rgbToOklab(rgb) {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Converts OKLab to linear-light sRGB, which may fall outside 0–1. */
function oklabToLinear({ L, a, b }) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklabToRgb(lab) {
  const [r, g, b] = oklabToLinear(lab).map((v) =>
    fromLinear(Math.min(1, Math.max(0, v))),
  );
  return { r, g, b };
}

export function oklabToOklch({ L, a, b }) {
  const C = Math.hypot(a, b);
  const h = C < 1e-4 ? 0 : (Math.atan2(b, a) * 180) / Math.PI;
  return { L, C, h: (h + 360) % 360 };
}

export function oklchToOklab({ L, C, h }) {
  const rad = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

const EPSILON = 1e-6;
function inGamut(lab) {
  return oklabToLinear(lab).every((v) => v >= -EPSILON && v <= 1 + EPSILON);
}

/**
 * Converts OKLCH to "#rrggbb". Out-of-gamut colours keep their lightness and
 * hue and lose chroma until they fit, which looks far better than clipping.
 */
export function oklchToHex({ L, C, h }) {
  L = Math.min(1, Math.max(0, L));
  C = Math.max(0, C);
  if (inGamut(oklchToOklab({ L, C, h }))) {
    return rgbToHex(oklabToRgb(oklchToOklab({ L, C, h })));
  }
  let low = 0;
  let high = C;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (inGamut(oklchToOklab({ L, C: mid, h }))) low = mid;
    else high = mid;
  }
  return rgbToHex(oklabToRgb(oklchToOklab({ L, C: low, h })));
}

export const hexToOklch = (hex) => oklabToOklch(rgbToOklab(hexToRgb(hex)));
export const hexToOklab = (hex) => rgbToOklab(hexToRgb(hex));

// --- Contrast -------------------------------------------------------------

/** WCAG 2 relative luminance, 0–1. */
export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Near-black or near-white, whichever reads better on the background. */
export function textColourFor(background) {
  const dark = "#111111";
  const light = "#ffffff";
  return contrastRatio(background, dark) >= contrastRatio(background, light)
    ? dark
    : light;
}

// --- Display formats ------------------------------------------------------

export const FORMATS = [
  { id: "hex", label: "HEX" },
  { id: "rgb", label: "RGB" },
  { id: "hsl", label: "HSL" },
  { id: "hsb", label: "HSB" },
  { id: "cmyk", label: "CMYK" },
  { id: "lab", label: "LAB" },
  { id: "oklch", label: "OKLCH" },
];

const round = (v, places = 0) => {
  const factor = 10 ** places;
  const n = Math.round(v * factor) / factor;
  return Object.is(n, -0) ? 0 : n;
};
const pct = (v) => `${round(v * 100)}%`;

/**
 * Formats a colour for display and copying. Formats that CSS understands use
 * modern CSS syntax so they can be pasted straight into a stylesheet.
 */
export function formatColour(hex, format = "hex") {
  const rgb = hexToRgb(hex);
  switch (format) {
    case "hex":
      return normaliseHex(hex);
    case "rgb":
      return `rgb(${round(rgb.r)} ${round(rgb.g)} ${round(rgb.b)})`;
    case "hsl": {
      const { h, s, l } = rgbToHsl(rgb);
      return `hsl(${round(h)} ${pct(s)} ${pct(l)})`;
    }
    case "hsb": {
      const { h, s, b } = rgbToHsb(rgb);
      return `hsb(${round(h)}, ${pct(s)}, ${pct(b)})`;
    }
    case "cmyk": {
      const { c, m, y, k } = rgbToCmyk(rgb);
      return `cmyk(${pct(c)}, ${pct(m)}, ${pct(y)}, ${pct(k)})`;
    }
    case "lab": {
      const { L, a, b } = rgbToLab(rgb);
      return `lab(${round(L)}% ${round(a)} ${round(b)})`;
    }
    case "oklch": {
      const { L, C, h } = oklabToOklch(rgbToOklab(rgb));
      return `oklch(${round(L * 100, 1)}% ${round(C, 3)} ${round(h, 1)})`;
    }
    default:
      throw new RangeError(`Unknown colour format: ${format}`);
  }
}
