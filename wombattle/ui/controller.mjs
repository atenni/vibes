// The controller: turns what the player clicks or taps into selections and
// commands.
//
// Design note: this is where "interaction design" lives. The same tap can
// mean different things depending on what's selected and what's under the
// finger. That's called a *context action*, and it's what lets an RTS work
// with one finger. The rule is the same on every device, so there's only
// one thing to learn: **a tap does the obvious thing to what's under it.**
//
// | Selected        | Tapped                      | Result                        |
// | --------------- | --------------------------- | ----------------------------- |
// | anything        | your unit                   | select it                     |
// | workers         | tree, log, junk, shinies    | **gather** it                 |
// | workers         | the billabong               | **fetch water**               |
// | workers         | your garden (finished)      | **farm** it                   |
// | workers         | your unfinished building    | **help build** it             |
// | units           | anything else, or ground    | **move** there                |
// | nothing         | your building               | select it (train, rally)      |
// | your building   | ground or a resource        | **set its rally point**       |
// | nothing         | anything else               | inspect it (info only)        |
//
// Desktop players also get the conventions they'd expect from any RTS or
// file manager:
//
// - **Right-click** (two-finger tap on a trackpad) always commands, even on
//   your own unit. RTS veterans reach for it by habit.
// - **Shift, ⌘ or Ctrl + click** adds a unit to the selection or removes it.
// - **Double-click** a unit selects all of yours of that kind on screen.
//
// Selection is *UI state*, not game state. It lives here, never in the
// world, because in multiplayer each player has their own selection and the
// simulation doesn't care what anybody has selected. Only commands cross the
// boundary. Everything here is pure, so the rules are unit-tested.

import { unitDef } from "../data/factions.mjs";
import { T } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";
import { gatherInfo } from "../sim/systems/economy.mjs";
import { getEntity, isBuilding, isUnit, terrainAt } from "../sim/world.mjs";

/**
 * @typedef {object} Selection
 * @property {number[]} units        Own units, sorted by id.
 * @property {number | null} building  An own building.
 * @property {number | null} inspect  Something else being looked at.
 */

// Finding a pile of bottle caps on a phone shouldn't be the hard part.
// Point out the nearest source without changing the selection or giving
// an order: the player still decides whether the walk is worth it.
/** @param {import('../sim/world.mjs').World} world
 * @param {number} player @param {string} resource
 * @param {{x:number,y:number}} from */
export function findSource(world, player, resource, from) {
  let nearest = null;
  let distance = Infinity;
  function consider(point) {
    const d = (point.x - from.x) ** 2 + (point.y - from.y) ** 2;
    if (d < distance) {
      nearest = point;
      distance = d;
    }
  }
  if (resource === "water") {
    const { terrain, width } = world.map;
    terrain.forEach((tile, i) => {
      if (tile === T.water)
        consider({
          x: ((i % width) + 0.5) * TILE,
          y: (Math.floor(i / width) + 0.5) * TILE,
        });
    });
  } else {
    for (const e of world.entities) {
      if (gatherInfo(e, player)?.resource === resource) consider(e);
    }
  }
  return nearest;
}

/** @returns {Selection} */
export function emptySelection() {
  return { units: [], building: null, inspect: null };
}

const only = (over) => ({ ...emptySelection(), ...over });

/**
 * Drops selected ids that no longer exist (units can die, trees get chopped
 * down between frames).
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {Selection} selection
 * @returns {Selection}
 */
export function pruneSelection(world, selection) {
  const units = selection.units.filter((id) => getEntity(world, id));
  const keep = (id) => (id !== null && getEntity(world, id) ? id : null);
  const building = keep(selection.building);
  const inspect = keep(selection.inspect);
  if (
    units.length === selection.units.length &&
    building === selection.building &&
    inspect === selection.inspect
  ) {
    return selection;
  }
  return { units, building, inspect };
}

const isOwnUnit = (entity, player) => isUnit(entity) && entity.owner === player;
const isOwnBuilding = (entity, player) =>
  isBuilding(entity) && entity.owner === player;
const sortIds = (ids) => [...new Set(ids)].sort((a, b) => a - b);

/** True if any selected unit is a worker (can gather and build). */
function hasWorkers(world, selection) {
  return selection.units.some((id) => {
    const e = getEntity(world, id);
    return isUnit(e) && unitDef(e.kind).worker;
  });
}

/**
 * @typedef {"select" | "selectBuilding" | "gather" | "water" | "repair" | "move" | "rally" | "inspect" | "none"} Intent
 */

/**
 * What a click or tap would do, without doing it. Used both to resolve the
 * click and to choose the hover cursor, so the cursor never lies.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {Selection} selection
 * @param {number | null} pickedId  Entity under the pointer.
 * @param {{ x: number, y: number }} ground  Ground point under the pointer (sub-tiles).
 * @param {"primary" | "secondary"} button
 * @returns {Intent}
 */
export function tapIntent(world, player, selection, pickedId, ground, button) {
  const picked = pickedId === null ? undefined : getEntity(world, pickedId);
  const hasUnits = selection.units.length > 0;
  const onWater =
    terrainAt(
      world,
      Math.floor(ground.x / TILE),
      Math.floor(ground.y / TILE),
    ) === T.water;

  if (button === "primary" && isOwnUnit(picked, player)) return "select";
  if (hasUnits) {
    if (hasWorkers(world, selection)) {
      if (gatherInfo(picked, player)) return "gather";
      if (isOwnBuilding(picked, player) && !picked.done) return "repair";
      if (picked === undefined && onWater) return "water";
    }
    return "move";
  }
  if (selection.building !== null) {
    if (button === "secondary" || !isOwnBuilding(picked, player))
      return "rally";
  }
  if (button === "secondary") return "none";
  if (isOwnBuilding(picked, player)) return "selectBuilding";
  return "inspect";
}

/**
 * Resolves a click or tap.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {Selection} selection
 * @param {{ picked: number | null, x: number, y: number, button: "primary" | "secondary", add?: boolean }} tap
 *   `picked` is the entity under the pointer; x, y the ground point
 *   (sub-tiles). `add` means Shift, ⌘ or Ctrl was held.
 * @returns {{ selection: Selection, command?: object, intent: Intent }}
 */
export function resolveTap(world, player, selection, tap) {
  const x = Math.round(tap.x);
  const y = Math.round(tap.y);
  const intent = tapIntent(
    world,
    player,
    selection,
    tap.picked,
    { x, y },
    tap.button,
  );
  const units = selection.units;
  switch (intent) {
    case "select": {
      const id = /** @type {number} */ (tap.picked);
      if (!tap.add) return { intent, selection: only({ units: [id] }) };
      const next = units.includes(id)
        ? units.filter((u) => u !== id)
        : sortIds([...units, id]);
      return { intent, selection: only({ units: next }) };
    }
    case "selectBuilding":
      return { intent, selection: only({ building: tap.picked }) };
    case "gather":
      return {
        intent,
        selection,
        command: { player, type: "gather", units, target: tap.picked },
      };
    case "water":
      return {
        intent,
        selection,
        command: { player, type: "gather", units, x, y },
      };
    case "repair":
      return {
        intent,
        selection,
        command: { player, type: "repair", units, target: tap.picked },
      };
    case "move":
      return {
        intent,
        selection,
        command: { player, type: "move", units, x, y },
      };
    case "rally": {
      const target = gatherInfo(
        tap.picked === null ? undefined : getEntity(world, tap.picked),
        player,
      );
      const command = {
        player,
        type: "rally",
        building: selection.building,
        x,
        y,
      };
      if (target) command.target = tap.picked;
      return { intent, selection, command };
    }
    case "inspect":
      return { intent, selection: only({ inspect: tap.picked }) };
    default:
      return { intent, selection };
  }
}

/**
 * Box selection keeps only the player's own units. With `add`, the boxed
 * units join the current selection instead of replacing it.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {number[]} ids  Entities whose feet are inside the box.
 * @param {Selection} [current]
 * @param {boolean} [add]
 * @returns {Selection}
 */
export function resolveBox(
  world,
  player,
  ids,
  current = emptySelection(),
  add = false,
) {
  const boxed = ids.filter((id) => isOwnUnit(getEntity(world, id), player));
  return only({ units: sortIds(add ? [...current.units, ...boxed] : boxed) });
}

/**
 * Double-click: every unit of the same kind as `id` among `visibleIds`.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {number} id
 * @param {number[]} visibleIds
 * @returns {Selection | null} null if `id` isn't one of the player's units.
 */
export function selectSameKind(world, player, id, visibleIds) {
  const clicked = getEntity(world, id);
  if (!isOwnUnit(clicked, player)) return null;
  const units = visibleIds.filter((v) => {
    const e = getEntity(world, v);
    return isOwnUnit(e, player) && e.kind === clicked.kind;
  });
  return only({ units: sortIds([...units, id]) });
}

/** All of a player's units: the "select all" button. */
export function selectAll(world, player) {
  return only({
    units: world.entities.filter((e) => isOwnUnit(e, player)).map((e) => e.id),
  });
}

/**
 * Idle workers: the "where are my lazy wombats?" button. Every AoE player
 * learns to hunt for idle villagers; a button makes it a habit.
 *
 * @returns {number[]}
 */
export function idleWorkers(world, player) {
  return world.entities
    .filter(
      (e) => isOwnUnit(e, player) && e.order === null && unitDef(e.kind).worker,
    )
    .map((e) => e.id);
}
