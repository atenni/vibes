// The world: the complete state of a match, and nothing else.
//
// Design rules that everything else relies on:
//
// 1. **Plain data only.** The world is JSON-safe: numbers, strings, arrays
//    and plain objects. No classes, Maps, Sets, functions or floats. That
//    makes save games, replays, hashing and (later) network snapshots
//    trivial: `JSON.stringify(world)` is the save file.
// 2. **Stable order.** Entities live in an array sorted by id. Ids only ever
//    increase, so appending keeps it sorted. Every system iterates in id
//    order, so two machines always process units in the same sequence.
// 3. **The world never touches the browser.** No DOM, canvas, audio or time.
//    The simulation advances only when `step()` is called (sim/tick.mjs).
//
// Entities use a deliberately simple "bag of fields" shape rather than a
// full entity-component system. With tens of units per side a flat array is
// fast enough, and it's much easier to read in a debugger.

import { FACTIONS, unitDef } from "../data/factions.mjs";
import { RESOURCE_NODES } from "../data/resources.mjs";
import { STARTING_RESOURCES, TILE } from "../data/tuning.mjs";
import { createRng } from "./rng.mjs";

/** Bump when the shape of the world or the rules change incompatibly, so old
 * saves and replays can be recognised rather than silently misplayed. */
export const SIM_VERSION = 1;

/**
 * @typedef {object} Player
 * @property {number} id         Index into world.players; also the owner id.
 * @property {string} faction    Key into FACTIONS.
 * @property {Record<string, number>} resources
 */

/**
 * @typedef {{ type: "move", path: [number, number][] }} Order
 *   `path` holds the remaining waypoints in sub-tile units.
 *
 * Every entity has the first five fields; the rest depend on what it is.
 * Units have hp and an order, resource nodes have an amount left.
 *
 * @typedef {object} Entity
 * @property {number} id
 * @property {string} kind        e.g. "wombat" or "gum"; looked up in data/.
 * @property {number} owner       Player id, or NATURE for unowned things.
 * @property {number} x           Sub-tile units.
 * @property {number} y
 * @property {number} [hp]
 * @property {Order | null} [order] What a unit is currently doing.
 * @property {number} [amount]    Resource left in a node.
 */

/** True for things that can take orders. Resource nodes have no `order`. */
export function isUnit(entity) {
  return "order" in entity;
}

/** Owner id for things that belong to nobody: trees, junk, wildlife. */
export const NATURE = -1;

/**
 * @typedef {object} World
 * @property {number} version
 * @property {number} tick
 * @property {import("./rng.mjs").RngState} rng
 * @property {number} nextId
 * @property {{ width: number, height: number, terrain: number[] }} map
 *   Size in tiles; terrain ids (data/terrain.mjs), row-major.
 * @property {Player[]} players
 * @property {Entity[]} entities  Sorted by id.
 */

/**
 * @typedef {object} MatchSettings
 * @property {number} seed
 * @property {{ width: number, height: number }} map
 * @property {{ faction: string }[]} players
 */

/**
 * Creates the world at tick 0. Everything that varies between matches comes
 * from `settings`, so the same settings always produce the same world.
 *
 * @param {MatchSettings} settings
 * @returns {World}
 */
export function createWorld(settings) {
  for (const p of settings.players) {
    if (!(p.faction in FACTIONS))
      throw new Error(`Unknown faction ${p.faction}`);
  }
  /** @type {World} */
  const world = {
    version: SIM_VERSION,
    tick: 0,
    rng: createRng(settings.seed),
    nextId: 1,
    map: {
      width: settings.map.width,
      height: settings.map.height,
      terrain: new Array(settings.map.width * settings.map.height).fill(0),
    },
    players: settings.players.map((p, id) => ({
      id,
      faction: p.faction,
      resources: { ...STARTING_RESOURCES },
    })),
    entities: [],
  };
  return world;
}

/**
 * Adds an entity and returns it. Coordinates are sub-tile units.
 *
 * @param {World} world
 * @param {{ kind: string, owner: number, x: number, y: number }} props
 */
export function spawnUnit(world, { kind, owner, x, y }) {
  /** @type {Entity} */
  const entity = {
    id: world.nextId++,
    kind,
    owner,
    x,
    y,
    hp: unitDef(kind).hp,
    order: null,
  };
  world.entities.push(entity);
  return entity;
}

/**
 * Adds a resource node, full. Coordinates are sub-tile units.
 *
 * @param {World} world
 * @param {{ kind: string, x: number, y: number }} props
 */
export function spawnNode(world, { kind, x, y }) {
  const def = RESOURCE_NODES[kind];
  if (!def) throw new Error(`Unknown resource node ${kind}`);
  /** @type {Entity} */
  const entity = {
    id: world.nextId++,
    kind,
    owner: NATURE,
    x,
    y,
    amount: def.amount,
  };
  world.entities.push(entity);
  return entity;
}

/** Terrain id at a tile, or -1 off the map. */
export function terrainAt(world, tx, ty) {
  const { width, height, terrain } = world.map;
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return -1;
  return terrain[ty * width + tx];
}

/**
 * Finds an entity by id with a binary search (entities are sorted by id).
 *
 * @param {World} world
 * @param {number} id
 * @returns {Entity | undefined}
 */
export function getEntity(world, id) {
  const list = world.entities;
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const midId = list[mid].id;
    if (midId === id) return list[mid];
    if (midId < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return undefined;
}

/** Map size in sub-tile units. */
export function mapBounds(world) {
  return { width: world.map.width * TILE, height: world.map.height * TILE };
}

/**
 * A deep copy, used for save/load and for tests that compare a world with
 * itself at a different point in time.
 *
 * @param {World} world
 * @returns {World}
 */
export function cloneWorld(world) {
  return structuredClone(world);
}
