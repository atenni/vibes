// Movement: turning "go there" into position changes, one tick at a time.
//
// Design note: movement is the most-felt system in an RTS. Players forgive a
// lot, but not units that dither, overshoot or get stuck. Three properties
// matter, in this order:
//
// 1. **Responsiveness.** A unit should visibly start moving on the next tick.
//    In multiplayer, input delay is hidden with an immediate local
//    acknowledgement (a click marker or a voice line), not by moving early.
// 2. **Predictability.** The same order should always produce the same route.
//    Here that's guaranteed by integer maths (sim/fixed.mjs).
// 3. **Plausibility.** Routing round obstacles (Phase 3: A* pathfinding) and
//    not stacking on top of each other (Phase 3: separation).
//
// For now units walk in a straight line. Speed is a *tuning* lever: it sets
// how long gathering trips take (economy), how quickly armies cross the map
// (aggression) and how easily a unit escapes (micro).

import { unitDef } from "../../data/factions.mjs";
import { stepTowards } from "../fixed.mjs";

/** @param {import("../world.mjs").World} world */
export function movementSystem(world) {
  for (const unit of world.entities) {
    const order = unit.order;
    if (order?.type !== "move") continue;
    const next = stepTowards(
      unit.x,
      unit.y,
      order.x,
      order.y,
      unitDef(unit.kind).speed,
    );
    unit.x = next.x;
    unit.y = next.y;
    if (next.arrived) unit.order = null;
  }
}
