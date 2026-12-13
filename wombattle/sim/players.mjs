// Per-player derived facts: what a player can afford, how much housing they
// have, which buildings they own. Pure functions of the world, so nothing
// here needs saving or syncing.

import { BUILDINGS } from "../data/buildings.mjs";
import { MAX_POPULATION } from "../data/tuning.mjs";
import { isBuilding, isUnit } from "./world.mjs";

/**
 * Population used (units alive) and the housing cap (from finished
 * buildings, never above MAX_POPULATION).
 *
 * Design note: the population cap is AoE's best "soft limit". You can always
 * raise it by building houses, so it never says *no*; it says *not yet,
 * unless you plan ahead*. Forgetting to build housing ("getting housed")
 * stalls production and is the most common beginner mistake, which makes it
 * a great early lesson.
 *
 * @param {import("./world.mjs").World} world
 * @param {number} player
 */
export function population(world, player) {
  let used = 0;
  let cap = 0;
  for (const e of world.entities) {
    if (e.owner !== player) continue;
    if (isUnit(e)) used++;
    else if (isBuilding(e) && e.done) cap += BUILDINGS[e.kind].pop;
  }
  return { used, cap: Math.min(cap, MAX_POPULATION) };
}

/** True if the player has at least `cost` of every resource. */
export function canAfford(player, cost) {
  return Object.entries(cost).every(
    ([r, n]) => (player.resources[r] ?? 0) >= n,
  );
}

/** Subtracts a cost (check canAfford first) and records it as spent. */
export function pay(player, cost) {
  for (const [r, n] of Object.entries(cost)) {
    player.resources[r] -= n;
    player.stats.spent[r] += n;
  }
}

/** Gives a cost back, e.g. when training is cancelled. */
export function refund(player, cost) {
  for (const [r, n] of Object.entries(cost)) {
    player.resources[r] += n;
    player.stats.spent[r] -= n;
  }
}
