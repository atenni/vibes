// Commands: the only way anything outside the simulation can change it.
//
// Design note: this is the "command pattern" that lockstep RTS games are
// built on. A tap on the screen doesn't move a unit. It produces a command,
// `{ tick, player, type: "move", units: [4, 7], x, y }`, which is fed into
// the simulation on a specific tick. The human player, the AI, a replay file
// and (later) a remote player over the network all produce the same kind of
// command, so the simulation can't tell them apart and needs no special cases.
//
// Benefits that fall out of this:
// - **Replays**: a match is `{ seed, settings, commands }`. Re-running the
//   commands reproduces it exactly.
// - **Multiplayer**: only commands go over the network (bytes per second),
//   never the world state (kilobytes per tick).
// - **Fairness**: validation lives *inside* the simulation. A buggy or
//   cheating client can send "move the enemy's units", and every machine
//   rejects it in the same way.
// - **Testing**: a test is a list of commands plus an assertion.
//
// Commands are plain JSON objects. Coordinates are sub-tile integers.

import { getEntity, mapBounds } from "./world.mjs";

/**
 * @typedef {{ tick: number, player: number }} CommandBase
 * @typedef {CommandBase & { type: "move", units: number[], x: number, y: number }} MoveCommand
 * @typedef {CommandBase & { type: "stop", units: number[] }} StopCommand
 * @typedef {MoveCommand | StopCommand} Command
 */

/**
 * Checks a command against the current world. Returns null if it's valid, or
 * a reason string. Validation must be deterministic and must not change the
 * world.
 *
 * @param {import("./world.mjs").World} world
 * @param {Command} command
 * @returns {string | null}
 */
export function validateCommand(world, command) {
  if (!world.players[command.player]) return "unknown player";
  const handler = HANDLERS[command.type];
  if (!handler) return `unknown command type ${command.type}`;
  return handler.validate(world, command);
}

/**
 * Applies a command that has already been validated.
 *
 * @param {import("./world.mjs").World} world
 * @param {Command} command
 */
export function applyCommand(world, command) {
  HANDLERS[command.type].apply(world, command);
}

/** Every unit id must exist and belong to the commanding player. */
function validateUnits(world, command) {
  if (!Array.isArray(command.units) || command.units.length === 0) {
    return "no units";
  }
  for (const id of command.units) {
    const entity = getEntity(world, id);
    if (!entity) return `unit ${id} does not exist`;
    if (entity.owner !== command.player) return `unit ${id} is not yours`;
  }
  return null;
}

/** Commanded entities, skipping any that died between issue and execution. */
function commandedUnits(world, command) {
  return command.units.map((id) => getEntity(world, id)).filter(Boolean);
}

const HANDLERS = {
  move: {
    validate(world, command) {
      const { width, height } = mapBounds(world);
      const { x, y } = command;
      if (!Number.isInteger(x) || !Number.isInteger(y)) {
        return "coordinates must be integers";
      }
      if (x < 0 || y < 0 || x >= width || y >= height) return "off the map";
      return validateUnits(world, command);
    },
    apply(world, command) {
      for (const unit of commandedUnits(world, command)) {
        unit.order = { type: "move", x: command.x, y: command.y };
      }
    },
  },
  stop: {
    validate: validateUnits,
    apply(world, command) {
      for (const unit of commandedUnits(world, command)) unit.order = null;
    },
  },
};
