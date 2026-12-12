// The walkability grid: which tiles a unit may stand on.
//
// A tile is blocked if its terrain isn't walkable (the billabong) or if a
// resource node or (later) a building occupies it. Units themselves never
// block tiles. Treating units as obstacles makes pathfinding change every
// tick and causes traffic jams; instead units path through each other and a
// light separation force (systems/movement.mjs) keeps them from stacking.
// Most RTS games make the same trade-off.
//
// The grid is rebuilt from the world when needed rather than stored in it.
// That keeps the world small and means the grid can never fall out of step
// with the entities it's derived from.

import { RESOURCE_NODES } from "../data/resources.mjs";
import { TERRAIN } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";

/**
 * @typedef {object} Grid
 * @property {number} width
 * @property {number} height
 * @property {Uint8Array} blocked  1 where units can't stand, row-major.
 */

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
    if (!(e.kind in RESOURCE_NODES)) continue;
    const tx = Math.floor(e.x / TILE);
    const ty = Math.floor(e.y / TILE);
    blocked[ty * width + tx] = 1;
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
