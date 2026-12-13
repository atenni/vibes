// Navigation helpers: turning "go there" or "go next to that" into waypoints.
//
// Two kinds of destination come up again and again:
//
// - **A point**, for a move order: walk exactly there if possible.
// - **Something solid**, for gathering, building or dropping off: you can't
//   stand *on* a tree or a Den, so walk to the closest open tile beside it.
//   AoE players never think about this; the game just makes it work, and
//   it's surprisingly fiddly to get right.
//
// Waypoints are sub-tile points ([x, y] pairs) for units to walk through, in
// order. An empty list means "already there".

import { TILE } from "../data/tuning.mjs";
import { distToFootprint2, isTouching, openSides } from "./grid.mjs";
import { findPath, octile } from "./path.mjs";

const centre = (t) => t * TILE + TILE / 2;
const tileOf = (v) => Math.floor(v / TILE);

/**
 * Waypoints for a unit to reach the point (x, y): A* through tile centres,
 * ending exactly at the point if it's reachable.
 *
 * @param {import("./grid.mjs").Grid} grid
 * @param {{ x: number, y: number }} unit
 * @returns {[number, number][]}
 */
export function pathToPoint(grid, unit, x, y) {
  const sx = tileOf(unit.x);
  const sy = tileOf(unit.y);
  const gx = tileOf(x);
  const gy = tileOf(y);
  const tiles = findPath(grid, sx, sy, gx, gy);
  /** @type {[number, number][]} */
  const path = tiles.map(({ tx, ty }) => [centre(tx), centre(ty)]);
  const last = tiles.at(-1);
  const reached = last
    ? last.tx === gx && last.ty === gy
    : sx === gx && sy === gy;
  if (reached) {
    if (path.length > 0) path[path.length - 1] = [x, y];
    else path.push([x, y]);
  }
  return path;
}

/**
 * Waypoints for a unit to stand beside a footprint, or null if no open tile
 * beside it can be reached. Picks the side tile nearest the unit (by octile
 * distance, ties in scan order), so every machine picks the same tile.
 *
 * @param {import("./grid.mjs").Grid} grid
 * @param {{ x: number, y: number }} unit
 * @param {import("./grid.mjs").Footprint} f
 * @returns {[number, number][] | null}
 */
export function pathBeside(grid, unit, f) {
  if (isTouching(unit.x, unit.y, f)) return [];
  const sx = tileOf(unit.x);
  const sy = tileOf(unit.y);
  let goal = null;
  let best = Infinity;
  for (const side of openSides(grid, f)) {
    const d = octile(sx, sy, side.tx, side.ty);
    if (d < best) {
      best = d;
      goal = side;
    }
  }
  if (!goal) return null;
  const tiles = findPath(grid, sx, sy, goal.tx, goal.ty);
  const last = tiles.at(-1);
  if (!last || last.tx !== goal.tx || last.ty !== goal.ty) return null;
  return tiles.map(({ tx, ty }) => [centre(tx), centre(ty)]);
}

/**
 * The entity among `candidates` whose footprint is nearest the tile
 * (tx, ty), within `maxTiles`, or null. Candidates come in id order and only
 * a strictly nearer one replaces the best, so ties go to the lowest id.
 *
 * @template T
 * @param {number} tx
 * @param {number} ty
 * @param {T[]} candidates
 * @param {(e: T) => import("./grid.mjs").Footprint} footprint
 * @param {number} [maxTiles]
 * @returns {T | null}
 */
export function nearestTo(tx, ty, candidates, footprint, maxTiles = Infinity) {
  let best = null;
  let bestD = Infinity;
  const limit = maxTiles * maxTiles;
  for (const e of candidates) {
    const d = distToFootprint2(tx, ty, footprint(e));
    if (d <= limit && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}
