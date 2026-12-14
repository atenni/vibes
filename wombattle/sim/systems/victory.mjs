// Design note: a countdown without opponents can turn into dead time.
// Give the player a last chance to optimise their routes. Measure deliveries
// against a snapshot, not the bank balance: spending never undoes a bonus.
import { BONUS, HOLD, PARTY, SAMPLE_INTERVAL } from "../../data/tuning.mjs";
import { unitDef } from "../../data/factions.mjs";
import { getEntity, isUnit } from "../world.mjs";

/** @param {import('../world.mjs').Player} player */
export function deliveries(player) {
  return Object.entries(PARTY).map(([key, goal]) => ({
    key,
    goal,
    amount: player.party
      ? Math.min(goal, player.stats.gathered[key] - player.party.baseline[key])
      : 0,
  }));
}

/** @param {import('../world.mjs').Player} player @param {number} tick */
export function remaining(player, tick) {
  if (!player.party) return HOLD;
  const bonuses = deliveries(player).filter((d) => d.amount === d.goal).length;
  return Math.max(0, HOLD - (tick - player.party.start) - bonuses * BONUS);
}

/** Sample after all systems, so the report and HUD agree on the finish tick.
 * @param {import('../world.mjs').World} world */
export function finishTick(world) {
  for (const e of world.entities) {
    if (isUnit(e) && !e.order && unitDef(e.kind).worker)
      world.players[e.owner].stats.idle++;
  }
  for (const p of world.players) {
    if (world.tick % SAMPLE_INTERVAL === 0)
      p.stats.history.push({ ...p.resources });
    if (!p.landmark) continue;
    const site = getEntity(world, p.landmark);
    if (!site) {
      p.landmark = 0;
      p.party = null;
      continue;
    }
    if (!site.done) continue;
    p.party ??= { start: world.tick, baseline: { ...p.stats.gathered } };
    // Simultaneous openings go to the lower player id.
    if (remaining(p, world.tick) === 0) world.winner ??= p.id;
  }
}
