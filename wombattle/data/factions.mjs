// Factions are data. The simulation asks "what does this faction's worker
// look like?" and never "is this player wombats?". That's what lets any
// faction be played by a human or by the AI, and lets new factions arrive
// without touching the core rules. Signature mechanics (wombat burrows, bin
// chickens flying over walls) will plug in as named hooks later; until then a
// faction is a table of unit and building definitions.
//
// Unit kinds are globally unique strings ("wombat", "ibis") so an entity's
// kind alone identifies its definition.

import { tilesPerSecond } from "./tuning.mjs";

/**
 * @typedef {object} UnitDef
 * @property {string} name     Display name.
 * @property {number} speed    Sub-tiles per tick.
 * @property {number} hp       Starting and maximum hit points.
 */

/**
 * @typedef {object} FactionDef
 * @property {string} name
 * @property {string} worker   Unit kind used for gathering and building.
 * @property {Record<string, UnitDef>} units
 */

/** @type {Record<string, FactionDef>} */
export const FACTIONS = {
  wombats: {
    name: "Wombats",
    worker: "wombat",
    units: {
      // Wombats are slow, steady and tough: the faction for players who like
      // to build. Slowness is a real cost because every gathering trip is a
      // walk, so it pushes wombat players to build drop-off points close to
      // resources.
      wombat: { name: "Wombat", speed: tilesPerSecond(1.2), hp: 60 },
    },
  },
  binChickens: {
    name: "Bin Chickens",
    worker: "ibis",
    units: {
      // Fast and fragile: the scavenging contrast to wombats. A placeholder
      // until Phase 9 gives the faction its mechanics.
      ibis: { name: "Ibis", speed: tilesPerSecond(2), hp: 35 },
    },
  },
};

/** Looks up a unit definition by kind across all factions. */
export function unitDef(kind) {
  for (const faction of Object.values(FACTIONS)) {
    if (kind in faction.units) return faction.units[kind];
  }
  throw new Error(`Unknown unit kind: ${kind}`);
}
