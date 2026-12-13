// Movement: turning "go there" into position changes, one tick at a time.
//
// Design note: movement is the most-felt system in an RTS. Players forgive a
// lot, but not units that dither, overshoot or get stuck. Three properties
// matter, in this order:
//
// 1. **Responsiveness.** A unit should visibly start moving on the next tick.
//    (In multiplayer, input delay is hidden with an instant local
//    acknowledgement, such as a tap marker or a voice line, not by moving
//    early.)
// 2. **Predictability.** The same order always produces the same route
//    (A* in sim/path.mjs, integer maths in sim/fixed.mjs).
// 3. **Plausibility.** Units walk round obstacles and don't stack into one
//    blob.
//
// Every order carries a `path` of waypoints, computed once when the order is
// given. Each tick a unit steps towards its next waypoint at its speed. A
// move order ends when its path does; other orders (gather, build) keep
// going, and their own systems decide what to do on arrival.
//
// **Separation** keeps units apart: any two units closer than their combined
// radius are each pushed half the overlap away from each other. It's the
// simplest of Craig Reynolds' "boids" steering rules. Units never block each
// other's paths (see sim/grid.mjs), so a crowd squeezes through a gap rather
// than jamming in it. Pushes that would shove a unit into a tree or the
// water are dropped.
//
// Speed is a key *tuning* lever: it sets how long gathering trips take
// (economy), how quickly armies cross the map (aggression) and how easily a
// unit escapes (micro).

import { unitDef } from "../../data/factions.mjs";
import { TILE } from "../../data/tuning.mjs";
import { div, isqrt, stepTowards } from "../fixed.mjs";
import { buildGrid, isOpen } from "../grid.mjs";
import { isUnit } from "../world.mjs";

/** True for a unit standing still at a job. */
function isWorking(unit) {
  const order = unit.order;
  return Boolean(order) && order.type !== "move" && order.path.length === 0;
}

/** How close units may get before separation pushes them apart. */
export const UNIT_RADIUS = Math.round(TILE * 0.28);

/** @param {import("../world.mjs").World} world */
export function movementSystem(world) {
  for (const unit of world.entities) {
    const order = isUnit(unit) ? unit.order : null;
    if (!order || order.path.length === 0) continue;
    let budget = unitDef(unit.kind).speed;
    // Spend the whole step, even across waypoints, so units don't slow down
    // at every corner.
    while (budget > 0 && order.path.length > 0) {
      const [wx, wy] = order.path[0];
      const before = { x: unit.x, y: unit.y };
      const next = stepTowards(unit.x, unit.y, wx, wy, budget);
      unit.x = next.x;
      unit.y = next.y;
      if (!next.arrived) break;
      budget -= isqrt((next.x - before.x) ** 2 + (next.y - before.y) ** 2);
      order.path.shift();
    }
    if (order.type === "move" && order.path.length === 0) unit.order = null;
  }
  separate(world);
}

/**
 * Pushes overlapping units apart. Units at work (gathering or building)
 * stand their ground and only push others, so a crowd round a tree doesn't
 * jostle the woodcutters off it. O(n²), which is fine for the few dozen
 * units a phone-sized match has; a spatial grid would replace it if needed.
 */
function separate(world) {
  const units = world.entities.filter(isUnit);
  if (units.length < 2) return;
  const grid = buildGrid(world);
  const min = UNIT_RADIUS * 2;
  /** Accumulate pushes first, then apply, so the result doesn't depend on
   * which pair was looked at first. */
  const pushX = new Array(units.length).fill(0);
  const pushY = new Array(units.length).fill(0);
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
      let d = isqrt(dx * dx + dy * dy);
      if (d >= min) continue;
      if (d === 0) {
        // Exactly on top of each other: split along a direction derived from
        // their ids, so it's deterministic but not always the same axis.
        dx = ((a.id * 7 + b.id * 3) % 5) - 2 || 1;
        dy = ((a.id * 3 + b.id * 7) % 5) - 2;
        d = isqrt(dx * dx + dy * dy);
      }
      // Each moves a quarter of the overlap per tick: gentle enough that
      // crowds settle smoothly instead of jittering.
      const overlap = min - d;
      const px = div(dx * overlap, d * 4);
      const py = div(dy * overlap, d * 4);
      // A working unit doesn't budge; the other takes the whole push.
      const aFixed = isWorking(a);
      const bFixed = isWorking(b);
      if (aFixed && bFixed) continue;
      const share = aFixed || bFixed ? 2 : 1;
      if (!aFixed) {
        pushX[i] -= px * share;
        pushY[i] -= py * share;
      }
      if (!bFixed) {
        pushX[j] += px * share;
        pushY[j] += py * share;
      }
    }
  }
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const nx = u.x + pushX[i];
    const ny = u.y + pushY[i];
    if (isOpen(grid, Math.floor(nx / TILE), Math.floor(ny / TILE))) {
      u.x = nx;
      u.y = ny;
    }
  }
}
