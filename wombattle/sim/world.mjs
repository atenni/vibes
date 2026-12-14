// The world: the complete state of a match, and nothing else.
//
// Design rules that everything else relies on:
//
// 1. **Plain data only.** The world is JSON-safe: numbers, strings, arrays,
//    null and plain objects. No classes, Maps, Sets, functions or floats.
//    That makes save games, replays, hashing and (later) network snapshots
//    trivial: `JSON.stringify(world)` is the save file.
// 2. **Stable order.** Entities live in an array sorted by id. Ids only ever
//    increase, so appending keeps it sorted. Every system iterates in id
//    order, so two machines always process units in the same sequence.
// 3. **The world never touches the browser.** No DOM, canvas, audio or time.
//    The simulation advances only when `step()` is called (sim/tick.mjs).
//
// Entities use a deliberately simple "bag of fields" shape rather than a
// full entity-component system, with a `type` field saying which bag it is.
// With tens of units per side a flat array is fast enough, and it's much
// easier to read in a debugger.

import { BUILDINGS } from "../data/buildings.mjs";
import { FACTIONS, unitDef } from "../data/factions.mjs";
import { RESOURCE_NODES } from "../data/resources.mjs";
import { RESOURCES, STARTING_RESOURCES, TILE } from "../data/tuning.mjs";
import { createRng } from "./rng.mjs";

/** Bump when the shape of the world or the rules change incompatibly, so old
 * saves and replays can be recognised rather than silently misplayed. */
export const SIM_VERSION = 3;

/**
 * @typedef {object} Player
 * @property {number} id         Index into world.players; also the owner id.
 * @property {string} faction    Key into FACTIONS.
 * @property {Record<string, number>} resources
 * @property {number} age
 * @property {number} landmark   Entity id or 0.
 * @property {{start:number, baseline:Record<string,number>} | null} party
 * @property {{ gathered: Record<string, number>, spent: Record<string, number>, idle:number, ages:number[], history:Record<string,number>[] }} stats
 *   Running totals for the end-of-match report.
 */

/**
 * What a unit is doing. Every order has a `path` of remaining waypoints
 * (sub-tile points); movement walks it and the owning system decides what
 * happens on arrival.
 *
 * @typedef {{ type: "move", path: [number, number][] }} MoveOrder
 * @typedef {object} GatherOrder
 * @property {"gather"} type
 * @property {"go" | "work" | "return"} phase
 * @property {number} target      Node or garden id; 0 when gathering water.
 * @property {[number, number] | null} water  Water tile, when gathering water.
 * @property {string} resource
 * @property {string} nodeKind    For finding another of the same kind.
 * @property {[number, number]} at  Tile of the target, for retargeting.
 * @property {number} dropoff     Building id while returning.
 * @property {number} progress    Ticks worked towards the next unit.
 * @property {[number, number][]} path
 * @typedef {{ type: "build", target: number, path: [number, number][], resume: { target: number, water: [number, number] | null } | null }} BuildOrder
 *   `resume` is what the builder was gathering before, to go back to after.
 * @typedef {MoveOrder | GatherOrder | BuildOrder} Order
 */

/**
 * @typedef {object} Unit
 * @property {"unit"} type
 * @property {number} id
 * @property {string} kind        e.g. "wombat"; see data/factions.mjs.
 * @property {number} owner       Player id.
 * @property {number} x           Sub-tile units.
 * @property {number} y
 * @property {number} hp
 * @property {Order | null} order
 * @property {string | null} carry   Resource being carried.
 * @property {number} carried
 *
 * @typedef {object} ResourceNode
 * @property {"node"} type
 * @property {number} id
 * @property {string} kind        e.g. "gum"; see data/resources.mjs.
 * @property {number} owner       Always NATURE.
 * @property {number} x
 * @property {number} y
 * @property {number} amount      Resource left.
 *
 * @typedef {object} Building
 * @property {"building"} type
 * @property {number} id
 * @property {string} kind        e.g. "den"; see data/buildings.mjs.
 * @property {number} owner
 * @property {number} x           Centre of the footprint, sub-tile units.
 * @property {number} y
 * @property {number} tx          Top (smallest x, y) tile of the footprint.
 * @property {number} ty
 * @property {number} hp
 * @property {boolean} done       False while it's a foundation.
 * @property {number} progress    Worker-ticks of construction so far.
 * @property {{ kind: string, progress: number }[]} queue  Units in training.
 * @property {{ x: number, y: number, target: number } | null} rally
 * @property {number} amount      Gatherable amount left (gardens), else 0.
 *
 * @typedef {Unit | ResourceNode | Building} Entity
 */

const zeroes = () => Object.fromEntries(RESOURCES.map((r) => [r, 0]));

/** Owner id for things that belong to nobody: trees, junk, wildlife. */
export const NATURE = -1;

export const isUnit = (e) => e?.type === "unit";
export const isNode = (e) => e?.type === "node";
export const isBuilding = (e) => e?.type === "building";

/**
 * @typedef {object} World
 * @property {number} version
 * @property {number} tick
 * @property {number | null} winner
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
  return {
    version: SIM_VERSION,
    tick: 0,
    winner: null,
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
      age: 0,
      landmark: 0,
      party: null,
      stats: {
        gathered: zeroes(),
        spent: zeroes(),
        idle: 0,
        ages: [0],
        history: [{ ...STARTING_RESOURCES }],
      },
    })),
    entities: [],
  };
}

/**
 * Adds a unit and returns it. Coordinates are sub-tile units.
 *
 * @param {World} world
 * @param {{ kind: string, owner: number, x: number, y: number }} props
 * @returns {Unit}
 */
export function spawnUnit(world, { kind, owner, x, y }) {
  /** @type {Unit} */
  const unit = {
    type: "unit",
    id: world.nextId++,
    kind,
    owner,
    x,
    y,
    hp: unitDef(kind).hp,
    order: null,
    carry: null,
    carried: 0,
  };
  world.entities.push(unit);
  return unit;
}

/**
 * Adds a resource node, full. Coordinates are sub-tile units.
 *
 * @param {World} world
 * @param {{ kind: string, x: number, y: number }} props
 * @returns {ResourceNode}
 */
export function spawnNode(world, { kind, x, y }) {
  const def = RESOURCE_NODES[kind];
  if (!def) throw new Error(`Unknown resource node ${kind}`);
  /** @type {ResourceNode} */
  const node = {
    type: "node",
    id: world.nextId++,
    kind,
    owner: NATURE,
    x,
    y,
    amount: def.amount,
  };
  world.entities.push(node);
  return node;
}

/**
 * Adds a building with its top tile at (tx, ty): a foundation, or finished
 * when `done` (for starting buildings).
 *
 * @param {World} world
 * @param {{ kind: string, owner: number, tx: number, ty: number, done?: boolean }} props
 * @returns {Building}
 */
export function spawnBuilding(world, { kind, owner, tx, ty, done = false }) {
  const def = BUILDINGS[kind];
  if (!def) throw new Error(`Unknown building ${kind}`);
  const half = (def.size * TILE) / 2;
  /** @type {Building} */
  const building = {
    type: "building",
    id: world.nextId++,
    kind,
    owner,
    x: tx * TILE + half,
    y: ty * TILE + half,
    tx,
    ty,
    hp: done ? def.hp : 1,
    done,
    progress: done ? def.buildTicks : 0,
    queue: [],
    rally: null,
    amount: done && def.yields ? def.yields.amount : 0,
  };
  world.entities.push(building);
  return building;
}

/** Removes an entity. Filtering keeps the array sorted by id. */
export function removeEntity(world, id) {
  world.entities = world.entities.filter((e) => e.id !== id);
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
