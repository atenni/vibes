// Map generation: a fair, varied battlefield from a single seed.
//
// Design note: a random map has two jobs that pull against each other.
// **Variety** keeps replays fresh: you can't use the same build order every
// time if the woodline moves. **Fairness** means nobody loses to the dice.
// AoE II's random maps resolve this by giving every player an identical
// "starting bundle" near home, then randomising everything else. We go a step
// further:
//
// 1. **Point symmetry.** The terrain noise is sampled so the map looks the
//    same when rotated 180° about its centre. Two players on opposite corners
//    get mirror-image surroundings, yet it still reads as natural landscape.
// 2. **Mirrored bundles.** Each player's woodline, grub logs, junk and
//    shinies are generated *once* as offsets, then mirrored for every
//    player. They are placed only where they fit for everyone.
// 3. **Contested centre.** The billabong (the only water) sits in the middle,
//    ringed by extra junk and shinies. Rich, but far from home: a risk you
//    choose to take.
// 4. **Guaranteed access.** Old roads run from each base to the billabong and
//    are cleared of trees, so no base can be walled in by a forest.
//
// The generator returns plain data in tile coordinates; sim/match.mjs turns
// it into world state. It uses only integer maths (see sim/fixed.mjs) and
// the world's seeded RNG, so a seed always gives the same map.

import { T, TERRAIN } from "../data/terrain.mjs";
import { isqrt } from "./fixed.mjs";
import { fractalNoise } from "./noise.mjs";
import { createRng, randInt, randRange } from "./rng.mjs";

/**
 * 16 compass directions as integer vectors of length ~100. Hard-coded rather
 * than computed with Math.cos so the results can't vary between engines.
 */
const DIRECTIONS = [
  [100, 0],
  [92, 38],
  [71, 71],
  [38, 92],
  [0, 100],
  [-38, 92],
  [-71, 71],
  [-92, 38],
  [-100, 0],
  [-92, -38],
  [-71, -71],
  [-38, -92],
  [0, -100],
  [38, -92],
  [71, -71],
  [92, -38],
];

/**
 * @typedef {object} GeneratedMap
 * @property {number} width
 * @property {number} height
 * @property {number[]} terrain   Row-major terrain ids, width × height.
 * @property {{ x: number, y: number }[]} starts  One per player, tile coords.
 * @property {{ kind: string, x: number, y: number }[]} nodes  Resource nodes.
 */

/**
 * @param {{ width: number, height: number, players: number, seed: number }} options
 * @returns {GeneratedMap}
 */
export function generateMap({ width, height, players, seed }) {
  if (players < 1 || players > 4) throw new RangeError("1 to 4 players");
  const rng = createRng(seed);
  const terrain = new Array(width * height).fill(T.grass);
  const occupied = new Uint8Array(width * height); // a resource node is here
  const idx = (x, y) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const cx = (width - 1) >> 1;
  const cy = (height - 1) >> 1;

  // Sample noise at the "canonical" half of the map so the result is
  // point-symmetric: (x, y) and (w-1-x, h-1-y) always match.
  const noiseSeed = randInt(rng, 2 ** 21);
  const symNoise = (x, y, scale, salt) => {
    const flip = idx(x, y) > idx(width - 1 - x, height - 1 - y);
    const sx = flip ? width - 1 - x : x;
    const sy = flip ? height - 1 - y : y;
    return fractalNoise(sx, sy, scale, noiseSeed ^ salt);
  };

  // 1. Ground: grass with blotches of dry grass and bare dirt.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (symNoise(x, y, 8, 0x11) > 150) terrain[idx(x, y)] = T.dry;
      if (symNoise(x, y, 6, 0x22) > 175) terrain[idx(x, y)] = T.dirt;
    }
  }

  // 2. The billabong: a wobbly pond in the centre with a sandy rim.
  // Distances are in sixteenths of a tile to keep everything integer. On an
  // even-sized map the true centre falls between tiles, so measure in
  // doubled coordinates (2x - (width - 1)) to keep the pond symmetric.
  const radius = Math.max(3, Math.round(Math.min(width, height) / 10)) * 16;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx2 = 2 * x - (width - 1);
      const dy2 = 2 * y - (height - 1);
      const d = isqrt((dx2 * dx2 + dy2 * dy2) * 64);
      const edge = radius + ((symNoise(x, y, 4, 0x33) - 128) >> 2);
      if (d < edge) terrain[idx(x, y)] = T.water;
      else if (d < edge + 20) terrain[idx(x, y)] = T.sand;
    }
  }

  // 3. Start positions on opposite corners, inset from the edges. The table
  // is point-symmetric, so a 2-player map is fair by construction. The
  // diagonal is chosen at random for variety.
  const inset = Math.round(Math.min(width, height) / 5);
  const far = (n) => n - 1 - inset;
  const corners =
    randInt(rng, 2) === 0
      ? [
          [inset, far(height)],
          [far(width), inset],
          [inset, inset],
          [far(width), far(height)],
        ]
      : [
          [inset, inset],
          [far(width), far(height)],
          [inset, far(height)],
          [far(width), inset],
        ];
  const starts = corners.slice(0, players).map(([x, y]) => ({ x, y }));
  // Mirror sign per player: +1 when the centre lies in the + direction.
  const mirrors = starts.map((s) => ({
    sx: s.x <= cx ? 1 : -1,
    sy: s.y <= cy ? 1 : -1,
  }));

  const nearStart = (x, y, r) =>
    starts.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 <= r * r);
  // Keep a 5 × 5 square clear round each start for the first building.
  const inClearing = (x, y) =>
    starts.some((s) => Math.abs(s.x - x) <= 2 && Math.abs(s.y - y) <= 2);
  const canHoldNode = (x, y) =>
    inside(x, y) &&
    TERRAIN[terrain[idx(x, y)]].walkable &&
    terrain[idx(x, y)] !== T.sand &&
    !occupied[idx(x, y)] &&
    !inClearing(x, y);

  /** @type {GeneratedMap["nodes"]} */
  const nodes = [];
  const place = (kind, x, y) => {
    occupied[idx(x, y)] = 1;
    nodes.push({ kind, x, y });
  };

  // 4. Old roads from each base to the billabong. Laid before resources so
  // forests and bundles never block them. A line drawn one way can step
  // differently from the same line drawn back, so each road is also stamped
  // at its mirror position to keep the map symmetric.
  for (const s of starts) {
    for (const [x, y] of line(s.x, s.y, cx, cy)) {
      if (terrain[idx(x, y)] === T.water || terrain[idx(x, y)] === T.sand)
        break;
      terrain[idx(x, y)] = T.road;
      terrain[idx(width - 1 - x, height - 1 - y)] = T.road;
    }
  }
  const isRoad = (x, y) => inside(x, y) && terrain[idx(x, y)] === T.road;

  // 5. The starting bundle, generated once as offsets and mirrored per player.
  // An offset is used only if it fits for every player, keeping things fair.
  const placeMirrored = (kind, ox, oy) => {
    const spots = starts.map((s, i) => [
      s.x + ox * mirrors[i].sx,
      s.y + oy * mirrors[i].sy,
    ]);
    if (!spots.every(([x, y]) => canHoldNode(x, y) && !isRoad(x, y)))
      return false;
    for (const [x, y] of spots) place(kind, x, y);
    return true;
  };
  /** Places `count` nodes in a blob at `distance` tiles in a random direction. */
  const bundleCluster = (kind, count, distance, spread) => {
    const [dx, dy] = DIRECTIONS[randInt(rng, DIRECTIONS.length)];
    const bx = Math.round((dx * distance) / 100);
    const by = Math.round((dy * distance) / 100);
    let placed = 0;
    for (let attempt = 0; attempt < count * 8 && placed < count; attempt++) {
      const ox = bx + randRange(rng, -spread, spread);
      const oy = by + randRange(rng, -spread, spread);
      if (placeMirrored(kind, ox, oy)) placed++;
    }
  };
  bundleCluster("gum", 22, randRange(rng, 6, 8), 3); // the home woodline
  bundleCluster("grubLog", 3, randRange(rng, 3, 4), 1);
  bundleCluster("junk", 4, randRange(rng, 6, 8), 1);
  bundleCluster("caps", 3, randRange(rng, 7, 9), 1);

  // 6. Contested riches around the billabong, copied by 180° rotation (and
  // by 90° on square maps) so no player's side is richer.
  const ring = (radius >> 4) + 3;
  for (const [kind, count] of [
    ["junk", 2],
    ["caps", 2],
  ]) {
    for (let i = 0; i < count; i++) {
      const [dx, dy] = DIRECTIONS[randRange(rng, 1, 3)]; // first quadrant, off-axis
      const x = cx + Math.round((dx * ring) / 100) + randRange(rng, -1, 1);
      const y = cy + Math.round((dy * ring) / 100) + randRange(rng, -1, 1);
      const spots = [
        [x, y],
        [width - 1 - x, height - 1 - y],
      ];
      if (width === height) spots.push([y, width - 1 - x], [height - 1 - y, x]);
      if (spots.every(([x, y]) => canHoldNode(x, y) && !isRoad(x, y))) {
        for (const [x, y] of spots) place(kind, x, y);
      }
    }
  }

  // 7. Wild forests from noise: scenery, extra sticks and natural walls.
  // Kept away from bases so there's room to build.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (symNoise(x, y, 7, 0x44) < 180) continue;
      if (!canHoldNode(x, y) || isRoad(x, y) || nearStart(x, y, 6)) continue;
      // Thin the forest a little, symmetrically, so it isn't a solid block.
      if (symNoise(x, y, 1, 0x55) < 40) continue;
      place("gum", x, y);
    }
  }

  // Sort nodes so world entity ids come out in a stable, readable order.
  nodes.sort((a, b) => a.y - b.y || a.x - b.x);
  return { width, height, terrain, starts, nodes };
}

/** Tiles on a straight line from (x0, y0) to (x1, y1) (Bresenham). */
export function line(x0, y0, x1, y1) {
  const points = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    points.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return points;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
