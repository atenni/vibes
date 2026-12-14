// Construction: workers turning foundations into buildings.
//
// Design note: AoE-style construction has three deliberate frictions, each a
// decision for the player:
//
// 1. **Pay up front.** The full cost is taken when the foundation is placed.
//    Placing is a commitment, not a reservation.
// 2. **Workers build, and stop gathering while they do.** Every builder is a
//    gatherer you've taken off the economy. Build time is in *worker-ticks*,
//    so two builders finish in half the time: speed costs income.
// 3. **Placement matters.** Buildings block movement. A Stockpile in the
//    wrong place adds walking; a row of Burrows can wall off a woodline.
//
// A builder walks beside the foundation, then adds one tick of progress per
// tick. Hit points rise with progress, so a half-built building is half as
// sturdy (that matters once things can attack it). When it finishes, the
// builders look for another unfinished building nearby to help with; if
// there's none they farm it (gardens), go back to what they were gathering
// before, or go idle. Small automations like this are what make an RTS
// economy feel looked after rather than micromanaged.

import { buildRate } from "../../data/tuning.mjs";
import { BUILDINGS } from "../../data/buildings.mjs";
import { TILE } from "../../data/tuning.mjs";
import { buildGrid, footprintOf, isTouching } from "../grid.mjs";
import { nearestTo, pathBeside } from "../nav.mjs";
import { getEntity, isBuilding, isUnit } from "../world.mjs";
import { orderGather } from "./economy.mjs";

/** How far (tiles) builders look for another foundation to help with. */
const HELP_RADIUS = 6;

/**
 * Gives a unit a build order for a foundation. Returns false if the
 * foundation can't be reached.
 *
 * @param {import("../grid.mjs").Grid} grid
 * @param {import("../world.mjs").Unit} unit
 * @param {import("../world.mjs").Building} building
 */
export function orderBuild(grid, unit, building) {
  const path = pathBeside(grid, unit, footprintOf(building));
  if (!path) return false;
  // Remember what the builder was gathering, to go back to it afterwards.
  const previous =
    unit.order?.type === "gather"
      ? unit.order
      : unit.order?.type === "build"
        ? unit.order.resume
        : null;
  const resume = previous
    ? { target: previous.target, water: previous.water }
    : null;
  unit.order = { type: "build", target: building.id, path, resume };
  return true;
}

/** @param {import("../world.mjs").World} world */
export function constructionSystem(world) {
  /** @type {import("../grid.mjs").Grid | null} */
  let grid = null;
  const getGrid = () => (grid ??= buildGrid(world));

  for (const unit of world.entities) {
    if (!isUnit(unit) || unit.order?.type !== "build") continue;
    const order = unit.order;
    const building = getEntity(world, order.target);
    // Still walking, unless already beside it (see economy.mjs).
    if (order.path.length > 0) {
      if (
        !isBuilding(building) ||
        !isTouching(unit.x, unit.y, footprintOf(building))
      )
        continue;
      order.path = [];
    }
    if (!isBuilding(building) || building.done) {
      helpNearby(world, getGrid(), unit);
      continue;
    }
    const f = footprintOf(building);
    if (!isTouching(unit.x, unit.y, f)) {
      const path = pathBeside(getGrid(), unit, f);
      if (path && path.length > 0) order.path = path;
      else unit.order = null;
      continue;
    }
    const def = BUILDINGS[building.kind];
    building.progress += buildRate(world.players[unit.owner].age);
    // HP grows with progress: from 1 at the start to full when done.
    building.hp = Math.max(
      1,
      Math.floor((def.hp * building.progress) / def.buildTicks),
    );
    if (building.progress >= def.buildTicks) finish(world, building);
  }
}

/** Completes a building. Gardens start growing; drop-offs open for business. */
function finish(world, building) {
  const def = BUILDINGS[building.kind];
  building.done = true;
  building.progress = def.buildTicks;
  building.hp = def.hp;
  if (def.yields) building.amount = def.yields.amount;
}

/**
 * After a build: help with another unfinished building nearby, or (for a
 * garden or a drop-off) get straight to work, else go idle.
 */
function helpNearby(world, grid, unit) {
  const finished = getEntity(world, unit.order.target);
  const tx = Math.floor(unit.x / TILE);
  const ty = Math.floor(unit.y / TILE);
  const foundations = world.entities.filter(
    (e) => isBuilding(e) && e.owner === unit.owner && !e.done,
  );
  const next = nearestTo(tx, ty, foundations, footprintOf, HELP_RADIUS);
  if (next && orderBuild(grid, unit, next)) return;
  const resume = unit.order.resume;
  unit.order = null;
  // A builder who finishes a garden starts farming it, as in AoE.
  if (
    isBuilding(finished) &&
    finished.done &&
    BUILDINGS[finished.kind].yields
  ) {
    if (orderGather(world, grid, unit, finished)) return;
  }
  // Otherwise back to whatever they were gathering before (or something
  // like it nearby, if it's gone).
  if (resume) {
    const target = resume.water ?? getEntity(world, resume.target);
    if (target && orderGather(world, grid, unit, target)) return;
  }
}
