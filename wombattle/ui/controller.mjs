// The controller: turns what the player clicks or taps into selections and
// commands.
//
// Design note: this is where "interaction design" lives. The same tap can
// mean different things depending on what's selected. That's called a
// *context action*, and it's what lets an RTS work with one finger. The rule
// is the same on every device, so there's only one thing to learn:
//
// | Selected     | Click / tap on            | Result                        |
// | ------------ | ------------------------- | ----------------------------- |
// | anything     | one of your units         | select it                     |
// | your units   | the ground, a tree, …     | **move** there                |
// | nothing      | anything else             | inspect it (info only)        |
//
// Desktop players also get the conventions they'd expect from any RTS or
// file manager:
//
// - **Right-click** (two-finger tap on a trackpad) always commands, even on
//   your own unit. RTS veterans reach for it by habit.
// - **Shift, ⌘ or Ctrl + click** adds a unit to the selection or removes it.
// - **Double-click** a unit selects all of yours of that kind on screen.
//
// Later phases add more context actions without changing the shape: click a
// tree with workers selected to gather, an enemy to attack, a building site
// to help build.
//
// Selection is *UI state*, not game state. It lives here, never in the
// world, because in multiplayer each player has their own selection and the
// simulation doesn't care what anybody has selected. Only commands cross the
// boundary. Everything here is pure, so the rules are unit-tested.

import { getEntity, isUnit } from "../sim/world.mjs";

/**
 * @typedef {object} Selection
 * @property {number[]} units      Own units, sorted by id.
 * @property {number | null} inspect  Something else being looked at.
 */

/** @returns {Selection} */
export function emptySelection() {
  return { units: [], inspect: null };
}

/**
 * Drops selected ids that no longer exist (units can die between frames).
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {Selection} selection
 * @returns {Selection}
 */
export function pruneSelection(world, selection) {
  const units = selection.units.filter((id) => getEntity(world, id));
  const inspect =
    selection.inspect !== null && getEntity(world, selection.inspect)
      ? selection.inspect
      : null;
  if (units.length === selection.units.length && inspect === selection.inspect)
    return selection;
  return { units, inspect };
}

const isOwnUnit = (entity, player) =>
  Boolean(entity) && entity.owner === player && isUnit(entity);
const sortIds = (ids) => [...new Set(ids)].sort((a, b) => a - b);

/**
 * What a click or tap would do, without doing it. Used both to resolve the
 * click and to choose the hover cursor, so the cursor never lies.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {Selection} selection
 * @param {number | null} pickedId  Entity under the pointer.
 * @param {"primary" | "secondary"} button
 * @returns {"select" | "move" | "inspect" | "none"}
 */
export function tapIntent(world, player, selection, pickedId, button) {
  const picked = pickedId === null ? null : getEntity(world, pickedId);
  const hasUnits = selection.units.length > 0;
  if (button === "secondary") return hasUnits ? "move" : "none";
  if (isOwnUnit(picked, player)) return "select";
  if (hasUnits) return "move";
  return "inspect";
}

/**
 * Resolves a click or tap.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {Selection} selection
 * @param {{ picked: number | null, x: number, y: number, button: "primary" | "secondary", add?: boolean }} tap
 *   `picked` is the entity under the pointer; x, y the ground point (sub-tiles).
 *   `add` means Shift, ⌘ or Ctrl was held.
 * @returns {{ selection: Selection, command?: object }}
 */
export function resolveTap(world, player, selection, tap) {
  const intent = tapIntent(world, player, selection, tap.picked, tap.button);
  switch (intent) {
    case "select": {
      const id = /** @type {number} */ (tap.picked);
      if (!tap.add) return { selection: { units: [id], inspect: null } };
      const units = selection.units.includes(id)
        ? selection.units.filter((u) => u !== id)
        : sortIds([...selection.units, id]);
      return { selection: { units, inspect: null } };
    }
    case "move": {
      const x = Math.round(tap.x);
      const y = Math.round(tap.y);
      return {
        selection,
        command: { player, type: "move", units: selection.units, x, y },
      };
    }
    case "inspect":
      return { selection: { units: [], inspect: tap.picked } };
    default:
      return { selection };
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
  return {
    units: sortIds(add ? [...current.units, ...boxed] : boxed),
    inspect: null,
  };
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
  return { units: sortIds([...units, id]), inspect: null };
}

/** All of a player's units: the "select all" button. */
export function selectAll(world, player) {
  return {
    units: world.entities.filter((e) => isOwnUnit(e, player)).map((e) => e.id),
    inspect: null,
  };
}
