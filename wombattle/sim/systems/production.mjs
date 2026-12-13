// Production: buildings training units.
//
// Design note: the training queue is the RTS's metronome. In AoE the most
// important early-game habit is keeping the town centre *always* producing
// workers: every second it sits idle is a worker you'll never get back, and
// that compounds. A short queue (MAX_QUEUE) lets players batch orders, but
// paying for the whole queue up front locks resources away, which is its
// own trade-off.
//
// Training pauses (rather than failing) when the player is out of housing,
// and the UI shows why. That turns the population cap into a nudge to build
// Burrows instead of a silent failure.
//
// New units appear on an open tile beside the building. With a rally point
// set they head there straight away, and if the rally point is a resource
// they start gathering it: one tap sets up a production line.

import { unitDef } from "../../data/factions.mjs";
import { TILE } from "../../data/tuning.mjs";
import { buildGrid, footprintOf, openSides } from "../grid.mjs";
import { pathToPoint } from "../nav.mjs";
import { octile } from "../path.mjs";
import { population } from "../players.mjs";
import { getEntity, isBuilding, spawnUnit } from "../world.mjs";
import { orderGather } from "./economy.mjs";

/** @param {import("../world.mjs").World} world */
export function productionSystem(world) {
  /** @type {import("../grid.mjs").Grid | null} */
  let grid = null;
  const getGrid = () => (grid ??= buildGrid(world));

  for (const building of world.entities) {
    if (!isBuilding(building) || !building.done || building.queue.length === 0)
      continue;
    const slot = building.queue[0];
    const def = unitDef(slot.kind);
    if (slot.progress < def.trainTicks) {
      slot.progress++;
      if (slot.progress < def.trainTicks) continue;
    }
    // Ready. Wait for housing if needed (the slot stays complete).
    const pop = population(world, building.owner);
    if (pop.used >= pop.cap) continue;
    const spot = exitTile(getGrid(), building);
    if (!spot) continue;
    building.queue.shift();
    const unit = spawnUnit(world, {
      kind: slot.kind,
      owner: building.owner,
      x: spot.tx * TILE + TILE / 2,
      y: spot.ty * TILE + TILE / 2,
    });
    sendToRally(world, getGrid(), building, unit);
  }
}

/**
 * The open tile beside a building where new units appear: the one nearest
 * the rally point if there is one, else the first in scan order.
 */
function exitTile(grid, building) {
  const sides = openSides(grid, footprintOf(building));
  if (!building.rally || sides.length === 0) return sides[0] ?? null;
  const rx = Math.floor(building.rally.x / TILE);
  const ry = Math.floor(building.rally.y / TILE);
  let best = sides[0];
  let bestD = Infinity;
  for (const s of sides) {
    const d = octile(s.tx, s.ty, rx, ry);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function sendToRally(world, grid, building, unit) {
  const rally = building.rally;
  if (!rally) return;
  if (rally.target) {
    const target = getEntity(world, rally.target);
    if (target && orderGather(world, grid, unit, target)) return;
  }
  const path = pathToPoint(grid, unit, rally.x, rally.y);
  if (path.length > 0) unit.order = { type: "move", path };
}
