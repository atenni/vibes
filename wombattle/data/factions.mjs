// Factions are data. The simulation asks "what does this faction's worker
// look like?" and never "is this player wombats?". That's what lets any
// faction be played by a human or by the AI, and lets new factions arrive
// without touching the core rules. Signature mechanics (wombat burrows, bin
// chickens flying over walls) will plug in as named hooks later; until then a
// faction is a table of unit and building definitions.
//
// Unit kinds are globally unique strings ("wombat", "ibis") so an entity's
// kind alone identifies its definition.

import { seconds, tilesPerSecond } from "./tuning.mjs";

/**
 * @typedef {object} UnitDef
 * @property {string} name     Display name.
 * @property {number} speed    Sub-tiles per tick.
 * @property {number} hp       Starting and maximum hit points.
 * @property {Record<string, number>} cost
 * @property {number} trainTicks
 * @property {boolean} worker  Can gather and build.
 */

/**
 * @typedef {object} FactionDef
 * @property {string} name
 * @property {string} worker     Unit kind used for gathering and building.
 * @property {string} home       Building kind each player starts with.
 * @property {string} landmark
 * @property {string[]} builds   Building kinds its workers can build.
 * @property {Record<string, UnitDef>} units
 */

/** @type {Record<string, FactionDef>} */
export const FACTIONS = {
  wombats: {
    name: "Wombats",
    worker: "wombat",
    landmark: "banana",
    home: "den",
    builds: ["burrow", "stockpile", "garden", "den"],
    units: {
      // Wombats are slow, steady and tough: the faction for players who like
      // to build. Slowness is a real cost because every gathering trip is a
      // walk, so it pushes wombat players to build drop-off points close to
      // resources.
      wombat: {
        name: "Wombat",
        speed: tilesPerSecond(1.2),
        hp: 60,
        cost: { grubs: 50 },
        trainTicks: seconds(12),
        worker: true,
      },
    },
  },
  binChickens: {
    name: "Bin Chickens",
    worker: "ibis",
    landmark: "banana",
    home: "den",
    builds: ["burrow", "stockpile", "garden", "den"],
    units: {
      // Fast and fragile: the scavenging contrast to wombats. A placeholder
      // until Phase 9 gives the faction its own buildings and mechanics.
      ibis: {
        name: "Ibis",
        speed: tilesPerSecond(2),
        hp: 35,
        cost: { grubs: 40 },
        trainTicks: seconds(10),
        worker: true,
      },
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
