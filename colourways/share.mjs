// URL encoding and export formats for palettes. Pure functions.

import { formatColour, normaliseHex } from "./colour.mjs";
import { MAX_COLOURS, MIN_COLOURS } from "./harmony.mjs";

/**
 * Encodes a palette in a URL hash: "#931f1d-937b63-8a9b68". Locked colours are
 * marked with a trailing "!" so a shared link keeps the user's locks.
 */
export function encodeHash(colours, locks = []) {
  return `#${colours.map((c, i) => c.slice(1) + (locks[i] ? "!" : "")).join("-")}`;
}

/** Parses a hash from encodeHash, or returns null if it isn't a palette. */
export function decodeHash(hash) {
  const parts = hash.replace(/^#/, "").split("-").filter(Boolean);
  if (parts.length < MIN_COLOURS || parts.length > MAX_COLOURS) return null;
  const colours = [];
  const locks = [];
  for (const part of parts) {
    const locked = part.endsWith("!");
    const hex = normaliseHex(locked ? part.slice(0, -1) : part);
    if (!hex || part.replace("!", "").length !== 6) return null;
    colours.push(hex);
    locks.push(locked);
  }
  return { colours, locks };
}

/** The palette's codes in the chosen format, one per line. */
export function paletteText(colours, format = "hex") {
  return colours.map((c) => formatColour(c, format)).join("\n");
}

export function paletteCss(colours, format = "hex") {
  const lines = colours.map(
    (c, i) => `  --colour-${i + 1}: ${formatColour(c, format)};`,
  );
  return `:root {\n${lines.join("\n")}\n}`;
}

export function paletteJson(colours) {
  return JSON.stringify(colours, null, 2);
}

/** A standalone SVG of the palette as vertical stripes with hex labels. */
export function paletteSvg(colours, { width = 1000, height = 500 } = {}) {
  const stripe = width / colours.length;
  const rects = colours
    .map((c, i) => {
      const x = Math.round(i * stripe * 100) / 100;
      const w = Math.round(stripe * 100) / 100;
      return `  <rect x="${x}" y="0" width="${w}" height="${height}" fill="${c}"/>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${rects}\n</svg>\n`;
}

export const EXPORTS = [
  { id: "text", label: "Codes", mime: "text/plain", extension: "txt" },
  { id: "css", label: "CSS variables", mime: "text/css", extension: "css" },
  { id: "json", label: "JSON", mime: "application/json", extension: "json" },
  { id: "svg", label: "SVG image", mime: "image/svg+xml", extension: "svg" },
];

export function exportPalette(id, colours, format) {
  switch (id) {
    case "text":
      return paletteText(colours, format);
    case "css":
      return paletteCss(colours, format);
    case "json":
      return paletteJson(colours);
    case "svg":
      return paletteSvg(colours);
    default:
      throw new RangeError(`Unknown export: ${id}`);
  }
}
