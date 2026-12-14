// Economy: the gather → carry → drop off loop.
//
// Design note: this loop is the heart of every Age of Empires game. A worker
// walks to a resource, works it until they're carrying a full load, walks
// to the nearest drop-off, deposits, and walks back. Everything interesting
// about the economy falls out of that loop:
//
// - **Walking is the hidden tax.** Income per worker is roughly
//   `load / (load × work time + round trip)`. Halve the walk and income can
//   nearly double, which is why building a Stockpile beside the woodline is
//   the first real decision a player makes.
// - **Carrying is risk.** A loaded worker that's interrupted (or, later,
//   killed) hasn't banked anything yet. Switching a worker to a different
//   resource drops what they're carrying, as in AoE, so constant
//   reassignment has a cost.
// - **Depletion forces movement.** Trees and logs run out, so the economy
//   slowly drifts away from home. Workers automatically look for the next
//   node of the same kind nearby; automating the obvious keeps attention
//   on real decisions, which matters doubly on a phone.
//
// A gather order moves through three phases, each ending when the unit's
// `path` is walked (movement.mjs does the walking):
//
//   go ──arrive──▶ work ──full──▶ return ──deposit──▶ go …
//
// The system runs after movement each tick, so a unit that arrives this
// tick starts working on the same tick.

import { BUILDINGS } from "../../data/buildings.mjs";
import { RESOURCE_NODES } from "../../data/resources.mjs";
import { T } from "../../data/terrain.mjs";
import {
  capacity,
  GARDEN_GATHER_TICKS,
  GATHER_TICKS,
  RETARGET_RADIUS,
  TILE,
} from "../../data/tuning.mjs";
import {
  buildGrid,
  distToFootprint2,
  footprintOf,
  isTouching,
  openSides,
} from "../grid.mjs";
import { nearestTo, pathBeside } from "../nav.mjs";
import {
  getEntity,
  isBuilding,
  isNode,
  isUnit,
  removeEntity,
  terrainAt,
} from "../world.mjs";

/**
 * What a target gives and how long each unit takes, or null if it can't be
 * gathered by `player`.
 *
 * @param {import("../world.mjs").World} world
 * @param {import("../world.mjs").Entity | undefined} target
 */
export function gatherInfo(target, player) {
  if (isNode(target) && target.amount > 0) {
    const gives = RESOURCE_NODES[target.kind].gives;
    return { resource: gives, ticks: GATHER_TICKS[gives] };
  }
  if (
    isBuilding(target) &&
    target.owner === player &&
    target.done &&
    target.amount > 0
  ) {
    const yields = BUILDINGS[target.kind].yields;
    if (yields) return { resource: yields.gives, ticks: GARDEN_GATHER_TICKS };
  }
  return null;
}

/** How many nearby alternatives to try when a target can't be reached. */
const MAX_ALTERNATIVES = 6;

/**
 * Gives a unit a gather order. `target` is a node or garden entity, or a
 * water tile `[tx, ty]`. If it can't be reached (say, a tree in the middle
 * of a forest) the nearest reachable one of the same kind is used instead.
 * Returns false if nothing suitable can be reached; the unit is unchanged.
 *
 * @param {import("../world.mjs").World} world
 * @param {import("../grid.mjs").Grid} grid
 * @param {import("../world.mjs").Unit} unit
 * @param {import("../world.mjs").Entity | [number, number]} target
 */
export function orderGather(world, grid, unit, target) {
  if (Array.isArray(target)) {
    // Tapping the middle of the billabong means "fetch water": use the
    // shoreline tiles nearest the tap, as the middle can't be reached.
    for (const [tx, ty] of shoreNear(world, grid, target[0], target[1])) {
      const f = { tx, ty, size: 1 };
      const path = pathBeside(grid, unit, f);
      if (!path) continue;
      assignGather(unit, {
        resource: "water",
        id: 0,
        water: [tx, ty],
        kind: "water",
        f,
        path,
      });
      return true;
    }
    return false;
  }
  const info = gatherInfo(target, unit.owner);
  if (!info) return false;
  const f = footprintOf(target);
  // The target first, then the nearest others of the same kind, nearest
  // first. A bounded list, so a forest of unreachable trees can't stall.
  const tried = [
    target,
    ...alternatives(
      world,
      grid,
      unit.owner,
      target.kind,
      f.tx,
      f.ty,
      target.id,
    ),
  ];
  for (const candidate of tried.slice(0, MAX_ALTERNATIVES + 1)) {
    const cf = footprintOf(candidate);
    const path = pathBeside(grid, unit, cf);
    if (path) {
      assignGather(unit, {
        resource: info.resource,
        id: candidate.id,
        water: null,
        kind: candidate.kind,
        f: cf,
        path,
      });
      return true;
    }
  }
  return false;
}

function assignGather(unit, { resource, id, water, kind, f, path }) {
  // Switching resource drops the load, as in AoE.
  if (unit.carry !== resource) {
    unit.carry = null;
    unit.carried = 0;
  }
  unit.order = {
    type: "gather",
    phase: "go",
    target: id,
    water: water ? [water[0], water[1]] : null,
    resource,
    nodeKind: kind,
    at: [f.tx, f.ty],
    dropoff: 0,
    progress: 0,
    path,
  };
}

/**
 * Water tiles with open ground beside them (the shore), nearest to tile
 * (tx, ty) first, up to MAX_ALTERNATIVES + 1 of them. Ties go to scan
 * order, so it's deterministic.
 *
 * @returns {[number, number][]}
 */
function shoreNear(world, grid, tx, ty) {
  const shore = [];
  const r = RETARGET_RADIUS;
  for (let y = ty - r; y <= ty + r; y++) {
    for (let x = tx - r; x <= tx + r; x++) {
      if (terrainAt(world, x, y) !== T.water) continue;
      if (openSides(grid, { tx: x, ty: y, size: 1 }).length === 0) continue;
      shore.push({ x, y, d: (x - tx) ** 2 + (y - ty) ** 2 });
    }
  }
  shore.sort((a, b) => a.d - b.d);
  return shore.slice(0, MAX_ALTERNATIVES + 1).map(({ x, y }) => [x, y]);
}

/**
 * Gatherable entities of `kind` within RETARGET_RADIUS of tile (tx, ty)
 * with an open side to stand on, nearest first (ties by id), excluding
 * `skipId`.
 */
function alternatives(world, grid, player, kind, tx, ty, skipId = 0) {
  const limit = RETARGET_RADIUS * RETARGET_RADIUS;
  return world.entities
    .filter((e) => e.kind === kind && e.id !== skipId && gatherInfo(e, player))
    .map((e) => ({ e, d: distToFootprint2(tx, ty, footprintOf(e)) }))
    .filter(
      ({ e, d }) => d <= limit && openSides(grid, footprintOf(e)).length > 0,
    )
    .sort((a, b) => a.d - b.d || a.e.id - b.e.id)
    .map(({ e }) => e);
}

/** The nearest finished drop-off of `player` that accepts `resource`. */
export function nearestDropoff(world, player, resource, tx, ty) {
  const candidates = world.entities.filter(
    (e) =>
      isBuilding(e) &&
      e.owner === player &&
      e.done &&
      BUILDINGS[e.kind].dropoff.includes(resource),
  );
  return nearestTo(tx, ty, candidates, footprintOf);
}

/** @param {import("../world.mjs").World} world */
export function economySystem(world) {
  /** @type {import("../grid.mjs").Grid | null} */
  let grid = null;
  const getGrid = () => (grid ??= buildGrid(world));
  const invalidate = () => (grid = null);

  // Iterate over a snapshot: depleted nodes are removed as we go.
  for (const unit of world.entities) {
    if (!isUnit(unit) || unit.order?.type !== "gather") continue;
    const order = unit.order;
    // Still walking, unless already close enough. A crowd can make the last
    // waypoint unreachable (someone else is standing on it), and touching
    // the target is all that matters.
    if (order.path.length > 0) {
      if (!closeEnough(world, order, unit)) continue;
      order.path = [];
    }

    if (order.phase === "go") {
      const target = currentTarget(world, order, unit.owner);
      if (!target) {
        retarget(world, getGrid(), unit);
      } else if (isTouching(unit.x, unit.y, target.footprint)) {
        order.phase = "work";
        order.progress = 0;
      } else {
        // Pushed aside or the way changed: find a new way there.
        const path = pathBeside(getGrid(), unit, target.footprint);
        if (path && path.length > 0) order.path = path;
        else retarget(world, getGrid(), unit);
      }
    } else if (order.phase === "work") {
      const target = currentTarget(world, order, unit.owner);
      if (!target) {
        if (unit.carried > 0) startReturn(world, getGrid(), unit);
        else retarget(world, getGrid(), unit);
        continue;
      }
      order.progress++;
      if (order.progress < target.ticks) continue;
      order.progress = 0;
      unit.carry = order.resource;
      unit.carried++;
      if (target.entity) {
        target.entity.amount--;
        if (target.entity.amount === 0) {
          removeEntity(world, target.entity.id);
          invalidate();
        }
      }
      if (
        unit.carried >= capacity(world.players[unit.owner].age) ||
        (target.entity && target.entity.amount === 0)
      ) {
        startReturn(world, getGrid(), unit);
      }
    } else if (order.phase === "return") {
      const dropoff = getEntity(world, order.dropoff);
      if (!dropoff || !isBuilding(dropoff) || !dropoff.done) {
        startReturn(world, getGrid(), unit);
      } else if (isTouching(unit.x, unit.y, footprintOf(dropoff))) {
        deposit(world, unit);
        goBack(world, getGrid(), unit);
      } else {
        const path = pathBeside(getGrid(), unit, footprintOf(dropoff));
        if (path && path.length > 0) order.path = path;
        else unit.order = null;
      }
    }
  }
}

/** True if the unit already touches what its current phase is heading for. */
function closeEnough(world, order, unit) {
  if (order.phase === "go") {
    const target = currentTarget(world, order, unit.owner);
    return Boolean(target) && isTouching(unit.x, unit.y, target.footprint);
  }
  if (order.phase === "return") {
    const dropoff = getEntity(world, order.dropoff);
    return (
      isBuilding(dropoff) && isTouching(unit.x, unit.y, footprintOf(dropoff))
    );
  }
  return false;
}

/**
 * The live target of a gather order with its footprint and gather speed, or
 * null if it's gone (chopped down, harvested out, or no longer water).
 */
function currentTarget(world, order, player) {
  if (order.water) {
    const [tx, ty] = order.water;
    if (terrainAt(world, tx, ty) !== T.water) return null;
    return {
      entity: null,
      footprint: { tx, ty, size: 1 },
      ticks: GATHER_TICKS.water,
    };
  }
  const entity = getEntity(world, order.target);
  const info = gatherInfo(entity, player);
  if (!info || info.resource !== order.resource) return null;
  return { entity, footprint: footprintOf(entity), ticks: info.ticks };
}

/** Heads for the nearest drop-off, or stops (still carrying) if there's none. */
function startReturn(world, grid, unit) {
  const order = unit.order;
  const tx = Math.floor(unit.x / TILE);
  const ty = Math.floor(unit.y / TILE);
  const dropoff = nearestDropoff(world, unit.owner, unit.carry, tx, ty);
  const path = dropoff ? pathBeside(grid, unit, footprintOf(dropoff)) : null;
  if (!dropoff || !path) {
    unit.order = null;
    return;
  }
  order.phase = "return";
  order.dropoff = dropoff.id;
  order.path = path;
}

/** Banks the load. */
function deposit(world, unit) {
  if (!unit.carry || unit.carried === 0) return;
  const player = world.players[unit.owner];
  player.resources[unit.carry] += unit.carried;
  player.stats.gathered[unit.carry] += unit.carried;
  unit.carry = null;
  unit.carried = 0;
}

/** After a deposit: back to the same target, or the nearest similar one. */
function goBack(world, grid, unit) {
  const order = unit.order;
  const target = currentTarget(world, order, unit.owner);
  if (target) {
    const path = pathBeside(grid, unit, target.footprint);
    if (path) {
      order.phase = "go";
      order.path = path;
      return;
    }
  }
  retarget(world, grid, unit);
}

/** The target is gone: find another of the same kind near it, or stop. */
function retarget(world, grid, unit) {
  const order = unit.order;
  const [tx, ty] = order.at;
  const [alt] = order.water
    ? []
    : alternatives(world, grid, unit.owner, order.nodeKind, tx, ty);
  if (alt && orderGather(world, grid, unit, alt)) return;
  if (unit.carried > 0) startReturn(world, grid, unit);
  else unit.order = null;
}
