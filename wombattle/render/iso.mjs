// Isometric projection: turning the square grid into a diamond.
//
// Design note: "isometric" in games almost always means 2:1 dimetric
// projection. Each tile is drawn as a diamond twice as wide as it is tall,
// which lines up neatly with pixels (two across, one down). Age of Empires,
// SimCity 2000 and Diablo all use it. The simulation knows nothing about it:
// the world is a plain square grid, and projection is purely a rendering
// concern. That's why swapping to a different camera would never touch the
// game rules.
//
//           world (square grid)              screen (diamond)
//
//           x →                                   (0,0)
//         ┌───┬───┐                               /    \
//       y │0,0│1,0│                          (0,1)      (1,0)
//       ↓ ├───┼───┤                               \    /
//         │0,1│1,1│                               (1,1)
//         └───┴───┘
//
// Moving +x goes right-and-down on screen, moving +y goes left-and-down. The
// inverse projection (screen → world) is what turns a tap into a tile; it's
// just the same two equations solved the other way round.
//
// "Iso pixels" are screen pixels at zoom 1, before the camera is applied.
// Floats are fine here: rendering never feeds back into the simulation.

import { TILE } from "../data/tuning.mjs";

/** Diamond width and height of one tile, in iso pixels. */
export const TILE_W = 64;
export const TILE_H = 32;

const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;

/**
 * World sub-tile coordinates (plus an optional height in tiles) to iso
 * pixels. `z` lifts a point straight up the screen, for tops of trees and
 * buildings.
 */
export function toIso(x, y, z = 0) {
  const tx = x / TILE;
  const ty = y / TILE;
  return { x: (tx - ty) * HALF_W, y: (tx + ty) * HALF_H - z * TILE_H };
}

/** Iso pixels back to world sub-tile coordinates, on the ground (z = 0). */
export function fromIso(ix, iy) {
  const a = ix / HALF_W;
  const b = iy / HALF_H;
  return { x: ((a + b) / 2) * TILE, y: ((b - a) / 2) * TILE };
}

/** The tile containing a world position. */
export function tileAt(x, y) {
  return { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
}

/**
 * Painter's algorithm key. Things further "back" (smaller x + y) are drawn
 * first, so nearer things overlap them. Ties break on x so equal-depth
 * objects never flicker between frames.
 */
export function depthKey(x, y) {
  return (x + y) * 2 + (x > y ? 1 : 0);
}

/** Bounding box of a width × height map, in iso pixels. */
export function mapIsoBounds(width, height) {
  return {
    minX: -height * HALF_W,
    maxX: width * HALF_W,
    minY: 0,
    maxY: (width + height) * HALF_H,
  };
}
