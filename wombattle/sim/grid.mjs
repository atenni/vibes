// The walkability grid: which tiles a unit may stand on.
//
// A tile is blocked if its terrain isn't walkable (the billabong), or if a
// resource node or building (finished or not) occupies it. Units themselves
// never block tiles. Treating units as obstacles makes pathfinding change
// every tick and causes traffic jams; instead units path through each other
// and a light separation force (systems/movement.mjs) keeps them from
// stacking. Most RTS games make the same trade-off.
//
// The grid is rebuilt from the world when needed rather than stored in it.
// That keeps the world small and means the grid can never fall out of step
// with the entities it's derived from.

import { BUILDINGS } from "../data/buildings.mjs";
import { TERRAIN } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";
import { isBuilding, isNode } from "./world.mjs";

/**
 * @typedef {object} Grid
 * @property {number} width
 * @property {number} height
 * @property {Uint8Array} blocked  1 where units can't stand, row-major.
 */

/**
 * A rectangle of tiles: what an entity occupies.
 * @typedef {{ tx: number, ty: number, size: number }} Footprint
 */

/**
 * The tiles an obstacle occupies, or null for units.
 *
 * @param {import("./world.mjs").Entity} e
 * @returns {Footprint | null}
 */
export function footprintOf(e) {
  if (isBuilding(e))
    return { tx: e.tx, ty: e.ty, size: BUILDINGS[e.kind].size };
  if (isNode(e))
    return { tx: Math.floor(e.x / TILE), ty: Math.floor(e.y / TILE), size: 1 };
  return null;
}

/**
 * @param {import("./world.mjs").World} world
 * @returns {Grid}
 */
export function buildGrid(world) {
  const { width, height, terrain } = world.map;
  const blocked = new Uint8Array(width * height);
  for (let i = 0; i < terrain.length; i++) {
    if (!TERRAIN[terrain[i]].walkable) blocked[i] = 1;
  }
  for (const e of world.entities) {
    const f = footprintOf(e);
    if (!f) continue;
    for (let y = f.ty; y < f.ty + f.size; y++) {
      for (let x = f.tx; x < f.tx + f.size; x++) blocked[y * width + x] = 1;
    }
  }
  return { width, height, blocked };
}

/** True if (tx, ty) is on the map and walkable. */
export function isOpen(grid, tx, ty) {
  return (
    tx >= 0 &&
    ty >= 0 &&
    tx < grid.width &&
    ty < grid.height &&
    !grid.blocked[ty * grid.width + tx]
  );
}

/**
 * The open tile nearest to (tx, ty), searching outwards ring by ring. Used
 * when the player taps a tree or the water: walk to the closest spot instead.
 * Ties go to the first tile found in a fixed scan order, so it's
 * deterministic. Returns null only if the whole map is blocked.
 */
export function nearestOpen(grid, tx, ty) {
  if (isOpen(grid, tx, ty)) return { tx, ty };
  const maxRing = Math.max(grid.width, grid.height);
  for (let r = 1; r < maxRing; r++) {
    let best = null;
    let bestD = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!isOpen(grid, tx + dx, ty + dy)) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = { tx: tx + dx, ty: ty + dy };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Open tiles touching a footprint (including diagonally), in scan order. */
export function openSides(grid, f) {
  const sides = [];
  for (let y = f.ty - 1; y <= f.ty + f.size; y++) {
    for (let x = f.tx - 1; x <= f.tx + f.size; x++) {
      const inside =
        x >= f.tx && x < f.tx + f.size && y >= f.ty && y < f.ty + f.size;
      if (!inside && isOpen(grid, x, y)) sides.push({ tx: x, ty: y });
    }
  }
  return sides;
}

/** True if a unit at sub-tile (x, y) is on or touching a footprint. */
export function isTouching(x, y, f) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  return (
    tx >= f.tx - 1 &&
    tx <= f.tx + f.size &&
    ty >= f.ty - 1 &&
    ty <= f.ty + f.size
  );
}

/** Squared distance in tiles from a tile to the nearest tile of a footprint. */
export function distToFootprint2(tx, ty, f) {
  const dx = Math.max(f.tx - tx, 0, tx - (f.tx + f.size - 1));
  const dy = Math.max(f.ty - ty, 0, ty - (f.ty + f.size - 1));
  return dx * dx + dy * dy;
}
