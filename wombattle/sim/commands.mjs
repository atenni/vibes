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
// Commands are plain JSON objects. Coordinates are sub-tile integers, ids
// are entity ids.
//
// | type      | fields                     | effect                              |
// | --------- | -------------------------- | ----------------------------------- |
// | advance   | age                        | pay for the next age                 |
// | move      | units, x, y                | walk there                          |
// | stop      | units                      | stand still                         |
// | gather    | units, target              | work a node or your garden          |
// | gather    | units, x, y (water tile)   | fetch water from the billabong      |
// | build     | units, kind, tx, ty        | pay, place a foundation, build it   |
// | repair    | units, target              | help build an existing foundation   |
// | train     | building, kind             | pay and queue a unit                |
// | cancel    | building, index            | unqueue and refund                  |
// | rally     | building, x, y, target?    | where new units go                  |

import { BUILDINGS } from "../data/buildings.mjs";
import { FACTIONS, unitDef } from "../data/factions.mjs";
import { T, TERRAIN } from "../data/terrain.mjs";
import { AGES, MAX_QUEUE, TILE } from "../data/tuning.mjs";
import { buildGrid, isOpen, nearestOpen } from "./grid.mjs";
import { pathToPoint } from "./nav.mjs";
import { canAfford, pay, refund } from "./players.mjs";
import { orderBuild } from "./systems/construction.mjs";
import { gatherInfo, orderGather } from "./systems/economy.mjs";
import {
  getEntity,
  isBuilding,
  isUnit,
  mapBounds,
  spawnBuilding,
  terrainAt,
} from "./world.mjs";

/**
 * @typedef {{ tick: number, player: number }} CommandBase
 * @typedef {CommandBase & { type: "move", units: number[], x: number, y: number }} MoveCommand
 * @typedef {CommandBase & { type: "stop", units: number[] }} StopCommand
 * @typedef {CommandBase & { type: "gather", units: number[], target?: number, x?: number, y?: number }} GatherCommand
 * @typedef {CommandBase & { type: "build", units: number[], kind: string, tx: number, ty: number }} BuildCommand
 * @typedef {CommandBase & { type: "repair", units: number[], target: number }} RepairCommand
 * @typedef {CommandBase & { type: "train", building: number, kind: string }} TrainCommand
 * @typedef {CommandBase & { type: "cancel", building: number, index: number }} CancelCommand
 * @typedef {CommandBase & { type: "rally", building: number, x: number, y: number, target?: number }} RallyCommand
 * @typedef {CommandBase & { type: "advance", age:number }} AdvanceCommand
 * @typedef {AdvanceCommand | MoveCommand | StopCommand | GatherCommand | BuildCommand | RepairCommand | TrainCommand | CancelCommand | RallyCommand} Command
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

const isInt = (n) => Number.isInteger(n);

function validatePoint(world, x, y) {
  const { width, height } = mapBounds(world);
  if (!isInt(x) || !isInt(y)) return "coordinates must be integers";
  if (x < 0 || y < 0 || x >= width || y >= height) return "off the map";
  return null;
}

/** Every unit id must exist and belong to the commanding player. */
function validateUnits(world, command, { workers = false } = {}) {
  if (!Array.isArray(command.units) || command.units.length === 0)
    return "no units";
  for (const id of command.units) {
    const entity = getEntity(world, id);
    if (!entity) return `unit ${id} does not exist`;
    if (entity.owner !== command.player) return `unit ${id} is not yours`;
    if (!isUnit(entity)) return `${id} is not a unit`;
    if (workers && !unitDef(entity.kind).worker) return `${id} can't do that`;
  }
  return null;
}

/** The player's own finished building, or a reason it isn't one. */
function ownBuilding(world, command) {
  const b = getEntity(world, command.building);
  if (!isBuilding(b)) return { reason: "not a building" };
  if (b.owner !== command.player) return { reason: "not your building" };
  if (!b.done) return { reason: "still being built" };
  return { building: b };
}

/** Commanded units, skipping any that died between issue and execution. */
function commandedUnits(world, command) {
  return command.units.map((id) => getEntity(world, id)).filter(isUnit);
}

/** Ends any job: units drop what they were doing (but keep carrying). */
function sendMoving(world, grid, units, x, y) {
  const slots = formationSlots(grid, x, y, units.length);
  units.forEach((unit, i) => {
    const [sx, sy] = slots[i];
    unit.order = { type: "move", path: pathToPoint(grid, unit, sx, sy) };
  });
}

/**
 * Whether a building of `kind` can go with its top tile at (tx, ty): every
 * tile on the map, buildable terrain, and free of nodes, buildings and units.
 * Units are excluded here (not in the grid) because a foundation dropped on
 * a wombat would trap it.
 *
 * @param {import("./world.mjs").World} world
 * @returns {string | null} Why not, or null if it fits.
 */
export function placementProblem(world, kind, tx, ty, grid = buildGrid(world)) {
  const def = BUILDINGS[kind];
  if (!def) return "unknown building";
  if (!isInt(tx) || !isInt(ty)) return "coordinates must be integers";
  for (let y = ty; y < ty + def.size; y++) {
    for (let x = tx; x < tx + def.size; x++) {
      const t = terrainAt(world, x, y);
      if (t < 0) return "off the map";
      if (!TERRAIN[t].buildable) return `can't build on ${TERRAIN[t].key}`;
      if (!isOpen(grid, x, y)) return "something is in the way";
    }
  }
  for (const e of world.entities) {
    if (!isUnit(e)) continue;
    const ux = Math.floor(e.x / TILE);
    const uy = Math.floor(e.y / TILE);
    if (ux >= tx && ux < tx + def.size && uy >= ty && uy < ty + def.size)
      return "something is in the way";
  }
  return null;
}

const HANDLERS = {
  advance: {
    validate(world, { player, age }) {
      const p = world.players[player];
      if (age !== p.age + 1 || !AGES[age]) return "not the next age";
      return canAfford(p, AGES[age].cost) ? null : "can't afford it";
    },
    apply(world, { player, age }) {
      const p = world.players[player];
      pay(p, AGES[age].cost);
      p.age = age;
      p.stats.ages.push(world.tick + 1);
    },
  },
  move: {
    validate(world, command) {
      return (
        validatePoint(world, command.x, command.y) ??
        validateUnits(world, command)
      );
    },
    apply(world, command) {
      sendMoving(
        world,
        buildGrid(world),
        commandedUnits(world, command),
        command.x,
        command.y,
      );
    },
  },

  stop: {
    validate: (world, command) => validateUnits(world, command),
    apply(world, command) {
      for (const unit of commandedUnits(world, command)) unit.order = null;
    },
  },

  gather: {
    validate(world, command) {
      const units = validateUnits(world, command, { workers: true });
      if (units) return units;
      if (command.target !== undefined) {
        if (!gatherInfo(getEntity(world, command.target), command.player))
          return "nothing to gather there";
        return null;
      }
      const point = validatePoint(world, command.x, command.y);
      if (point) return point;
      const tx = Math.floor(command.x / TILE);
      const ty = Math.floor(command.y / TILE);
      return terrainAt(world, tx, ty) === T.water ? null : "not water";
    },
    apply(world, command) {
      const grid = buildGrid(world);
      const target =
        command.target !== undefined
          ? getEntity(world, command.target)
          : /** @type {[number, number]} */ ([
              Math.floor(command.x / TILE),
              Math.floor(command.y / TILE),
            ]);
      for (const unit of commandedUnits(world, command)) {
        // If this unit can't reach it, it gets a nearby alternative or stays
        // put; others in the group are unaffected.
        if (!orderGather(world, grid, unit, target)) unit.order = null;
      }
    },
  },

  build: {
    validate(world, command) {
      const units = validateUnits(world, command, { workers: true });
      if (units) return units;
      const player = world.players[command.player];
      const faction = FACTIONS[player.faction];
      if (command.kind === faction.landmark) {
        if (player.age !== AGES.length - 1) return "reach Neon first";
        if (player.landmark) return "already placed";
      } else if (!faction.builds.includes(command.kind))
        return `can't build ${command.kind}`;
      if (!canAfford(player, BUILDINGS[command.kind].cost))
        return "can't afford it";
      return placementProblem(world, command.kind, command.tx, command.ty);
    },
    apply(world, command) {
      const player = world.players[command.player];
      pay(player, BUILDINGS[command.kind].cost);
      const building = spawnBuilding(world, {
        kind: command.kind,
        owner: command.player,
        tx: command.tx,
        ty: command.ty,
      });
      if (command.kind === FACTIONS[player.faction].landmark)
        player.landmark = building.id;
      const grid = buildGrid(world);
      for (const unit of commandedUnits(world, command)) {
        if (!orderBuild(grid, unit, building)) unit.order = null;
      }
    },
  },

  repair: {
    validate(world, command) {
      const units = validateUnits(world, command, { workers: true });
      if (units) return units;
      const b = getEntity(world, command.target);
      if (!isBuilding(b) || b.owner !== command.player)
        return "not your building";
      if (b.done) return "already built";
      return null;
    },
    apply(world, command) {
      const grid = buildGrid(world);
      const building = /** @type {import("./world.mjs").Building} */ (
        getEntity(world, command.target)
      );
      for (const unit of commandedUnits(world, command)) {
        if (!orderBuild(grid, unit, building)) unit.order = null;
      }
    },
  },

  train: {
    validate(world, command) {
      const { building, reason } = ownBuilding(world, command);
      if (reason) return reason;
      if (!BUILDINGS[building.kind].trains.includes(command.kind))
        return `can't train ${command.kind} here`;
      if (building.queue.length >= MAX_QUEUE) return "queue is full";
      if (!canAfford(world.players[command.player], unitDef(command.kind).cost))
        return "can't afford it";
      return null;
    },
    apply(world, command) {
      const building = /** @type {import("./world.mjs").Building} */ (
        getEntity(world, command.building)
      );
      pay(world.players[command.player], unitDef(command.kind).cost);
      building.queue.push({ kind: command.kind, progress: 0 });
    },
  },

  cancel: {
    validate(world, command) {
      const { building, reason } = ownBuilding(world, command);
      if (reason) return reason;
      if (!isInt(command.index) || !building.queue[command.index])
        return "nothing queued there";
      return null;
    },
    apply(world, command) {
      const building = /** @type {import("./world.mjs").Building} */ (
        getEntity(world, command.building)
      );
      const [slot] = building.queue.splice(command.index, 1);
      refund(world.players[command.player], unitDef(slot.kind).cost);
    },
  },

  rally: {
    validate(world, command) {
      const { reason } = ownBuilding(world, command);
      return reason ?? validatePoint(world, command.x, command.y);
    },
    apply(world, command) {
      const building = /** @type {import("./world.mjs").Building} */ (
        getEntity(world, command.building)
      );
      const target =
        command.target !== undefined &&
        gatherInfo(getEntity(world, command.target), command.player)
          ? command.target
          : 0;
      building.rally = { x: command.x, y: command.y, target };
    },
  },
};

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
