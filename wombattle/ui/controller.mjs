// The controller: turns what the player taps into selections and commands.
//
// Design note: this is where "interaction design" lives. The same tap can
// mean different things depending on what's selected. That's called a
// *context action*, and it's what lets an RTS work with one finger:
//
// | Selected        | Tapped             | Result                          |
// | --------------- | ------------------ | ------------------------------- |
// | nothing         | your unit          | select it                       |
// | nothing         | anything else      | inspect it (info only)          |
// | your units      | another of yours   | select that instead             |
// | your units      | ground / tree / …  | **command**: move there         |
//
// Later phases add more context actions without changing the shape: tap a
// tree with workers selected to gather, an enemy to attack, a building
// site to help build.
//
// Selection is *UI state*, not game state. It lives here, never in the
// world, because in multiplayer each player has their own selection and the
// simulation doesn't care what anybody has selected. Only commands cross the
// boundary.
//
// Everything here is pure, so the rules are unit-tested.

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
  entity && entity.owner === player && isUnit(entity);

/**
 * Resolves a tap.
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {Selection} selection
 * @param {{ picked: number | null, x: number, y: number, kind: "context" | "select" | "command" }} tap
 *   `picked` is the entity under the finger; x, y the ground point (sub-tiles).
 * @returns {{ selection: Selection, command?: object }}
 */
export function resolveTap(world, player, selection, tap) {
  const picked = tap.picked === null ? null : getEntity(world, tap.picked);
  const commanding = selection.units.length > 0 && tap.kind !== "select";

  if (tap.kind !== "command" && isOwnUnit(picked, player)) {
    return { selection: { units: [picked.id], inspect: null } };
  }
  if (commanding) {
    const x = Math.round(tap.x);
    const y = Math.round(tap.y);
    return {
      selection,
      command: { player, type: "move", units: selection.units, x, y },
    };
  }
  if (tap.kind === "command") return { selection };
  return { selection: { units: [], inspect: picked ? picked.id : null } };
}

/**
 * Box selection keeps only the player's own units. An empty box clears the
 * selection, which doubles as a quick "deselect all".
 *
 * @param {import("../sim/world.mjs").World} world
 * @param {number} player
 * @param {number[]} ids  Entities whose feet are inside the box.
 * @returns {Selection}
 */
export function resolveBox(world, player, ids) {
  const units = ids
    .filter((id) => isOwnUnit(getEntity(world, id), player))
    .sort((a, b) => a - b);
  return { units, inspect: null };
}

/** All of a player's units: the "select army" button. */
export function selectAll(world, player) {
  return {
    units: world.entities.filter((e) => isOwnUnit(e, player)).map((e) => e.id),
    inspect: null,
  };
}
