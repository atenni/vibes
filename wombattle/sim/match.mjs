// Matches and replays: a whole game as data.
//
// Because the simulation is deterministic and only changes through commands,
// a match is completely described by:
//
//   { version, settings, commands, ticks, hash }
//
// `settings` (seed, map size, players) builds the starting world, `commands`
// are replayed on their ticks, and `hash` is the world's fingerprint after
// `ticks` ticks. If replaying doesn't reproduce `hash`, either the rules have
// changed (check `version`) or something non-deterministic has crept in.
//
// This one idea serves several purposes: save games (store the record, not
// the world), bug reports ("here's the replay"), regression tests and, later,
// network play, where each peer runs the same records.

import { TILE } from "../data/tuning.mjs";
import { FACTIONS } from "../data/factions.mjs";
import { hashWorld } from "./hash.mjs";
import { step } from "./tick.mjs";
import { generateMap } from "./map.mjs";
import { BUILDINGS } from "../data/buildings.mjs";
import {
  createWorld,
  SIM_VERSION,
  spawnBuilding,
  spawnNode,
  spawnUnit,
} from "./world.mjs";

/** Workers each player starts with, beside their home building. As in AoE:
 * three workers and a town centre is the classic opening. */
export const STARTING_WORKERS = 3;

/**
 * @typedef {object} MatchRecord
 * @property {number} version
 * @property {import("./world.mjs").MatchSettings} settings
 * @property {import("./commands.mjs").Command[]} commands
 * @property {number} ticks   How many ticks were played.
 * @property {string} [hash]  World hash after `ticks` ticks.
 */

/**
 * Builds the tick-0 world for a match: generate the map from the seed, then
 * add resource nodes and each player's starting units.
 *
 * @param {import("./world.mjs").MatchSettings} settings
 */
export function startMatch(settings) {
  const world = createWorld(settings);
  const map = generateMap({
    width: world.map.width,
    height: world.map.height,
    players: world.players.length,
    seed: settings.seed,
  });
  world.map.terrain = map.terrain;
  const centre = (tile) => tile * TILE + TILE / 2;
  for (const node of map.nodes) {
    spawnNode(world, { kind: node.kind, x: centre(node.x), y: centre(node.y) });
  }
  for (const player of world.players) {
    const start = map.starts[player.id];
    const faction = FACTIONS[player.faction];
    // The home building sits on the start tile (the map keeps a 5 × 5
    // clearing there); workers stand in a row just below it.
    const size = BUILDINGS[faction.home].size;
    const tx = start.x - (size >> 1);
    const ty = start.y - (size >> 1);
    spawnBuilding(world, {
      kind: faction.home,
      owner: player.id,
      tx,
      ty,
      done: true,
    });
    for (let i = 0; i < STARTING_WORKERS; i++) {
      spawnUnit(world, {
        kind: faction.worker,
        owner: player.id,
        x: centre(tx + i),
        y: centre(ty + size),
      });
    }
  }
  return world;
}

/** The start tile of each player, recomputed from settings (cheap, pure). */
export function startTiles(settings) {
  return generateMap({
    width: settings.map.width,
    height: settings.map.height,
    players: settings.players.length,
    seed: settings.seed,
  }).starts;
}

/**
 * Groups commands by tick so each tick can fetch its own in O(1).
 *
 * @param {import("./commands.mjs").Command[]} commands
 * @returns {Map<number, import("./commands.mjs").Command[]>}
 */
export function commandsByTick(commands) {
  const byTick = new Map();
  for (const command of commands) {
    const list = byTick.get(command.tick);
    if (list) list.push(command);
    else byTick.set(command.tick, [command]);
  }
  return byTick;
}

/**
 * Plays a match record from tick 0 and returns the final world.
 *
 * @param {MatchRecord} record
 */
export function playRecord(record) {
  if (record.version !== SIM_VERSION) {
    throw new Error(
      `Record is for sim version ${record.version}; this is version ${SIM_VERSION}`,
    );
  }
  const world = startMatch(record.settings);
  const byTick = commandsByTick(record.commands);
  while (world.winner === null && world.tick < record.ticks)
    step(world, byTick.get(world.tick));
  return world;
}

/**
 * Replays a record and checks it still produces its stored hash.
 *
 * @param {MatchRecord} record
 * @returns {{ ok: boolean, expected?: string, actual: string }}
 */
export function verifyRecord(record) {
  const actual = hashWorld(playRecord(record));
  return { ok: actual === record.hash, expected: record.hash, actual };
}
