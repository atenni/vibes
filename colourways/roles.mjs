// Maps a palette of any size onto the five colour roles the designs use.
// Designs need to know which colour is dark and which is light to stay
// legible, so roles are ordered by lightness rather than palette order.

import { hexToOklch, textColourFor } from "./colour.mjs";
import { mix } from "./harmony.mjs";

export const ROLE_COUNT = 5;

/**
 * Five colours from darkest (index 0) to lightest (index 4). Larger palettes
 * are sampled evenly; smaller ones are filled with OKLab blends.
 */
export function roleColours(colours) {
  const sorted = [...colours].sort((a, b) => hexToOklch(a).L - hexToOklch(b).L);
  if (sorted.length === 0) return [];
  if (sorted.length === 1) return Array(ROLE_COUNT).fill(sorted[0]);
  return Array.from({ length: ROLE_COUNT }, (_, i) => {
    const position = (i * (sorted.length - 1)) / (ROLE_COUNT - 1);
    const low = Math.floor(position);
    const t = position - low;
    return t < 1e-9 ? sorted[low] : mix(sorted[low], sorted[low + 1], t);
  });
}

/** The most colourful colour in the palette, for highlights. */
export function accentColour(colours) {
  return colours.reduce(
    (best, c) => (hexToOklch(c).C > hexToOklch(best).C ? c : best),
    colours[0],
  );
}

/** CSS custom properties for a palette: --c1…--c5, --on1…--on5, --accent, --on-accent. */
export function roleProperties(colours) {
  const roles = roleColours(colours);
  const accent = accentColour(colours);
  const properties = {};
  roles.forEach((c, i) => {
    properties[`--c${i + 1}`] = c;
    properties[`--on${i + 1}`] = textColourFor(c);
  });
  properties["--accent"] = accent;
  properties["--on-accent"] = textColourFor(accent);
  return properties;
}
