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

import { TILE } from "../data/tuning.mjs";
import { buildGrid, isOpen, nearestOpen } from "./grid.mjs";
import { findPath } from "./path.mjs";
import { getEntity, isUnit, mapBounds } from "./world.mjs";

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
    if (!isUnit(entity)) return `${id} is not a unit`;
  }
  return null;
}

/** Commanded entities, skipping any that died between issue and execution. */
function commandedUnits(world, command) {
  return command.units.map((id) => getEntity(world, id)).filter(Boolean);
}

/**
 * Destinations for a group move. Design note: if every unit in a group heads
 * for the same point they arrive as a scrum and shove each other about.
 * Instead each unit gets its own open tile, nearest the target first. A
 * single unit goes exactly where the player tapped (if it's open).
 *
 * @returns {[number, number][]} Sub-tile points, one per unit, in unit order.
 */
export function formationSlots(grid, x, y, count) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  const centre = (t) => t * TILE + TILE / 2;
  const first = nearestOpen(grid, tx, ty);
  if (!first) return Array.from({ length: count }, () => [x, y]);
  const exact = first.tx === tx && first.ty === ty;
  /** @type {[number, number][]} */
  const slots = [exact ? [x, y] : [centre(first.tx), centre(first.ty)]];
  // Then the open tiles round it, ring by ring, nearest first.
  for (
    let r = 1;
    slots.length < count && r < Math.max(grid.width, grid.height);
    r++
  ) {
    const ring = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (isOpen(grid, first.tx + dx, first.ty + dy)) ring.push([dx, dy]);
      }
    }
    ring.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
    for (const [dx, dy] of ring) {
      if (slots.length === count) break;
      slots.push([centre(first.tx + dx), centre(first.ty + dy)]);
    }
  }
  while (slots.length < count) slots.push(slots[0]);
  return slots;
}

/**
 * Waypoints (sub-tile points) for a unit to reach (x, y): A* through tile
 * centres, ending exactly at the destination if it's reachable.
 *
 * @returns {[number, number][]}
 */
function planPath(grid, unit, x, y) {
  const sx = Math.floor(unit.x / TILE);
  const sy = Math.floor(unit.y / TILE);
  const gx = Math.floor(x / TILE);
  const gy = Math.floor(y / TILE);
  const tiles = findPath(grid, sx, sy, gx, gy);
  /** @type {[number, number][]} */
  const path = tiles.map(({ tx, ty }) => [
    tx * TILE + TILE / 2,
    ty * TILE + TILE / 2,
  ]);
  const reached =
    tiles.length === 0
      ? sx === gx && sy === gy
      : tiles.at(-1).tx === gx && tiles.at(-1).ty === gy;
  if (reached) {
    if (path.length > 0) path[path.length - 1] = [x, y];
    else path.push([x, y]);
  }
  return path;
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
      const units = commandedUnits(world, command);
      const grid = buildGrid(world);
      const slots = formationSlots(grid, command.x, command.y, units.length);
      units.forEach((unit, i) => {
        const [x, y] = slots[i];
        unit.order = { type: "move", path: planPath(grid, unit, x, y) };
      });
    },
  },
  stop: {
    validate: validateUnits,
    apply(world, command) {
      for (const unit of commandedUnits(world, command)) unit.order = null;
    },
  },
};
