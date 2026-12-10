// The catalogue: named colours grouped by distinct value, sorted and placed
// in families. Pure functions only.

import { distance, hexToOklch } from "./colour.mjs";
import { NAMES, NOTES } from "./names.mjs";

// Families are a judgement call, so they are listed by hand rather than
// derived from hue: "wheat" is a brown to most eyes, whatever its hue angle.
const FAMILY_LIST = {
  Reds: "crimson red firebrick darkred maroon brown indianred lightcoral salmon darksalmon lightsalmon tomato orangered",
  Oranges: "coral darkorange orange sandybrown peachpuff",
  Browns:
    "rosybrown sienna saddlebrown chocolate peru burlywood tan wheat navajowhite moccasin bisque",
  Yellows:
    "gold yellow goldenrod darkgoldenrod khaki darkkhaki palegoldenrod lemonchiffon lightgoldenrodyellow lightyellow",
  Greens:
    "olive darkolivegreen olivedrab yellowgreen greenyellow chartreuse lawngreen darkgreen green lime limegreen forestgreen palegreen lightgreen darkseagreen springgreen seagreen mediumseagreen mediumspringgreen mediumaquamarine aquamarine",
  Cyans:
    "turquoise lightseagreen mediumturquoise darkcyan teal cyan aqua paleturquoise darkturquoise cadetblue",
  Blues:
    "powderblue lightblue skyblue deepskyblue lightskyblue steelblue dodgerblue lightsteelblue cornflowerblue royalblue blue mediumblue darkblue navy midnightblue",
  Purples:
    "slateblue mediumslateblue darkslateblue lavender mediumpurple blueviolet indigo rebeccapurple darkviolet darkorchid mediumorchid thistle plum violet darkmagenta magenta fuchsia purple orchid",
  Pinks: "mediumvioletred hotpink deeppink palevioletred pink lightpink",
  Whites:
    "white snow ghostwhite whitesmoke seashell linen ivory beige floralwhite oldlace antiquewhite blanchedalmond papayawhip cornsilk mintcream honeydew azure aliceblue lightcyan lavenderblush mistyrose",
  Greys:
    "black dimgray dimgrey gray grey darkgray darkgrey silver lightgray lightgrey gainsboro slategray slategrey lightslategray lightslategrey darkslategray darkslategrey",
};

export const FAMILIES = Object.keys(FAMILY_LIST);

const familyOf = new Map(
  Object.entries(FAMILY_LIST).flatMap(([family, list]) =>
    list.split(" ").map((keyword) => [keyword, family]),
  ),
);

/**
 * One entry per distinct colour. Colours with two names (aqua and cyan, gray
 * and grey) share an entry; `id` is the first keyword alphabetically.
 */
export const COLOURS = [...Map.groupBy(NAMES, (n) => n.hex)].map(
  ([hex, names]) => {
    const keywords = names.map((n) => n.keyword);
    const { L, C, h } = hexToOklch(hex);
    return {
      id: keywords[0],
      hex,
      words: names.map((n) => n.words),
      keywords,
      family: familyOf.get(keywords[0]),
      note: keywords.map((k) => NOTES[k]).find(Boolean) ?? null,
      L,
      C,
      h,
    };
  },
);

const byId = new Map(
  COLOURS.flatMap((colour) => colour.keywords.map((k) => [k, colour])),
);

/** Finds a colour by any of its keywords, ignoring case and spaces. */
export function findColour(name) {
  return byId.get(String(name).toLowerCase().replaceAll(/[\s-]/g, "")) ?? null;
}

/** Colours with almost no chroma read as greys and sort apart from the hues. */
const isNeutral = (c) => c.C < 0.02;

// Start the wheel in the pinks so reds aren't split across both ends.
const HUE_START = 345;
const wheel = (c) => (c.h - HUE_START + 360) % 360;

export const SORTS = [
  { id: "family", label: "Families" },
  { id: "spectrum", label: "Spectrum" },
  { id: "lightness", label: "Lightness" },
  { id: "alphabet", label: "A–Z" },
];

/** Hue position on the map, 0–1, starting in the pinks. */
export const huePosition = (h) => ((h - HUE_START + 360) % 360) / 360;

/** Spectrum order: hues round the wheel, then neutrals from white to black. */
export function spectrum(colours = COLOURS) {
  const hues = colours
    .filter((c) => !isNeutral(c))
    .sort((a, b) => wheel(a) - wheel(b));
  const neutrals = colours.filter(isNeutral).sort((a, b) => b.L - a.L);
  return [...hues, ...neutrals];
}

/** Sections of colours for a sort mode: [{ title, colours }]. */
export function arrange(mode, colours = COLOURS) {
  switch (mode) {
    case "family":
      return FAMILIES.map((family) => ({
        title: family,
        colours: colours
          .filter((c) => c.family === family)
          .sort((a, b) => a.L - b.L),
      }));
    case "spectrum":
      return [{ title: "Spectrum", colours: spectrum(colours) }];
    case "lightness":
      return [
        {
          title: "Dark to light",
          colours: [...colours].sort((a, b) => a.L - b.L),
        },
      ];
    case "alphabet":
      return [
        {
          title: "A–Z",
          colours: [...colours].sort((a, b) => a.id.localeCompare(b.id)),
        },
      ];
    default:
      throw new RangeError(`Unknown sort: ${mode}`);
  }
}

/** The `count` nearest colours by perceptual distance, closest first. */
export function neighbours(colour, count = 6, colours = COLOURS) {
  return colours
    .filter((c) => c !== colour)
    .map((c) => ({ colour: c, distance: distance(colour.hex, c.hex) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count)
    .map((n) => n.colour);
}

/**
 * Display name for a colour. Spelling pairs (gray and grey) show the British
 * spelling once; true aliases (aqua and cyan) are joined with "or". Every
 * keyword still appears alongside, and search matches both.
 */
export function displayName(colour) {
  const [first, ...rest] = colour.words;
  const spellings = rest.every((w) => w.replaceAll("grey", "gray") === first);
  if (spellings && rest.length) return first.replaceAll("gray", "grey");
  return colour.words.join(" or ");
}

/**
 * Drift order. "spectrum" walks the wheel; "wander" is a seeded shuffle that
 * still avoids two near-identical colours in a row.
 */
export function driftOrder(mode, random = Math.random, colours = COLOURS) {
  if (mode === "spectrum") return spectrum(colours);
  const pool = [...colours];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (let i = 1; i < pool.length; i++) {
    if (distance(pool[i - 1].hex, pool[i].hex) < 0.08) {
      const swap = pool.findIndex(
        (c, j) => j > i && distance(pool[i - 1].hex, c.hex) >= 0.08,
      );
      if (swap > 0) [pool[i], pool[swap]] = [pool[swap], pool[i]];
    }
  }
  return pool;
}

/** Hue position (0–1, from pink round to pink) and darkness (0–1) on the map. */
export function mapPosition(colour) {
  return isNeutral(colour)
    ? { neutral: true, x: 0, y: 1 - colour.L }
    : { neutral: false, x: wheel(colour) / 360, y: 1 - colour.L };
}
