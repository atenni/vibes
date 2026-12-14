// The fixed-step loop: the heartbeat of the simulation.
//
// Design note: the simulation advances in discrete ticks of equal length
// (TICKS_PER_SECOND in data/tuning.mjs), never by "however long the last
// frame took". A fixed step is what makes the game deterministic: a phone
// running at 30 frames per second and a desktop at 120 both run exactly the
// same ticks with exactly the same results. The renderer runs as fast as it
// likes and interpolates between the last two ticks for smooth motion (see
// Glenn Fiedler's classic article "Fix Your Timestep!").
//
// Each tick has a fixed shape:
//
//   1. Apply this tick's commands, in a deterministic order.
//   2. Run every system, in a fixed order.
//   3. Advance the tick counter.
//
// System order is a design decision, not an accident. For example, if combat
// runs before movement, a unit stepping into range is hit next tick rather
// than this tick. Whatever the choice, it must never vary.

import { finishTick } from "./systems/victory.mjs";
import { applyCommand, validateCommand } from "./commands.mjs";
import { constructionSystem } from "./systems/construction.mjs";
import { economySystem } from "./systems/economy.mjs";
import { movementSystem } from "./systems/movement.mjs";
import { productionSystem } from "./systems/production.mjs";

/**
 * Systems run in this order every tick. Add new systems here, deliberately.
 * @type {((world: import("./world.mjs").World) => void)[]}
 */
export const SYSTEMS = [
  // Walk first, so a unit that arrives this tick can start work this tick.
  movementSystem,
  economySystem,
  constructionSystem,
  // Last, so a unit trained this tick isn't also moved this tick.
  productionSystem,
];

/**
 * Advances the world by one tick, mutating it in place.
 *
 * Commands are sorted by player id. The sort is stable, so each player's
 * commands keep the order they were issued in. Over a network, commands from
 * different players may *arrive* in any order, but they're always *applied*
 * in the same order.
 *
 * @param {import("./world.mjs").World} world
 * @param {import("./commands.mjs").Command[]} [commands] Commands for this tick.
 * @returns {{ command: import("./commands.mjs").Command, reason: string }[]}
 *   Rejected commands, for debugging and UI feedback. They never affect the world.
 */
export function step(world, commands = []) {
  if (world.winner !== null)
    return commands.map((command) => ({ command, reason: "match over" }));
  const rejected = [];
  const ordered = commands.toSorted((a, b) => a.player - b.player);
  for (const command of ordered) {
    if (command.tick !== world.tick) {
      rejected.push({ command, reason: `scheduled for tick ${command.tick}` });
      continue;
    }
    const reason = validateCommand(world, command);
    if (reason) rejected.push({ command, reason });
    else applyCommand(world, command);
  }
  for (const system of SYSTEMS) system(world);
  world.tick++;
  finishTick(world);
  return rejected;
}
