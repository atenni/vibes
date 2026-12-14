// The local "network": how commands get from the player to the simulation.
//
// Design note: in single-player this looks like needless ceremony. Why not
// apply a tap straight away? Because this is the seam where multiplayer will
// plug in. In lockstep networking each command is scheduled for a tick a
// little in the future (the "input delay", typically 100-200 ms), sent to
// every peer, and only executed once every peer has that tick's commands.
// Everyone then runs the identical tick.
//
// The local link does the same with zero delay and one peer. Swapping it for
// a WebRTC link later won't touch the UI or the simulation: both only talk
// to `submit()` and `takeTick()`.
//
// It also records every command it delivers, so any match can be saved as a
// replay (sim/match.mjs) at any moment.

import { SIM_VERSION } from "../sim/world.mjs";

/**
 * @param {import("../sim/world.mjs").MatchSettings} settings
 */
export function createLocalLink(settings) {
  /** Commands waiting for the next tick, without a tick number yet. */
  let pending = [];
  /** Everything delivered so far, with tick numbers: the replay log. */
  const log = [];

  return {
    /** Queue a command from the local player (no `tick` field needed). */
    submit(command) {
      pending.push(command);
    },

    // Let a new player look around before starting the solo stopwatch.
    get started() {
      return pending.length > 0 || log.length > 0;
    },

    /** Commands to run on `tick`. Called once per simulation step. */
    takeTick(tick) {
      if (pending.length === 0) return [];
      const commands = pending.map((c) => ({ ...c, tick }));
      pending = [];
      log.push(...commands);
      return commands;
    },

    /** A replay record of the match so far. */
    record(ticks, hash) {
      return {
        version: SIM_VERSION,
        settings,
        commands: [...log],
        ticks,
        hash,
      };
    },
  };
}
