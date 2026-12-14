// Building definitions.
//
// Design note: in an economy-first RTS, buildings are mostly *answers to
// economic questions*:
//
// - "My workers walk too far" → a **Stockpile** (drop-off) near the work.
// - "I can't train more" → a **Burrow** (housing). Running out of housing
//   ("being housed") is the classic early mistake; the population cap turns
//   it into a planning problem rather than a hard limit.
// - "The grub logs are running out" → a **Garden**: renewable food that
//   costs **water**, which only comes from the contested billabong.
// - The **Den** is the town centre: drop-off for everything, trains
//   workers, and the thing you must not lose.
//
// Costs are paid when the foundation is placed (as in AoE), so placing is a
// commitment. Build time is per worker: two builders finish in half the time.
//
// Kinds are globally unique strings, like unit kinds, so an entity's kind
// identifies its definition.

import { RESOURCES, seconds } from "./tuning.mjs";

/**
 * @typedef {object} BuildingDef
 * @property {string} name
 * @property {number} size          Footprint is size × size tiles.
 * @property {Record<string, number>} cost
 * @property {number} buildTicks    Worker-ticks to finish (one worker).
 * @property {number} hp
 * @property {number} pop           Housing provided when complete.
 * @property {readonly string[]} dropoff  Resources that can be deposited here.
 * @property {readonly string[]} trains   Unit kinds it can train.
 * @property {{ gives: string, amount: number }} [yields]  Gatherable, like a garden.
 * @property {string} blurb         One line for the build menu.
 */

/** @type {Record<string, BuildingDef>} */
export const BUILDINGS = {
  banana: {
    name: "Big Banana",
    size: 3,
    cost: { sticks: 800, tin: 400, shinies: 300, water: 200 },
    // A whole crew can raise it in under a minute in the Neon Age.
    buildTicks: seconds(600),
    hp: 1200,
    pop: 0,
    dropoff: [],
    trains: [],
    blurb: "Keep it lit until opening night!",
  },
  den: {
    name: "Den",
    size: 3,
    cost: { sticks: 200, tin: 100 },
    buildTicks: seconds(90),
    hp: 600,
    pop: 5,
    dropoff: RESOURCES,
    trains: ["wombat"],
    blurb: "Trains wombats. Takes everything.",
  },
  burrow: {
    name: "Burrow",
    size: 2,
    cost: { sticks: 30 },
    buildTicks: seconds(15),
    hp: 150,
    pop: 5,
    dropoff: [],
    trains: [],
    blurb: "Room for 5 more.",
  },
  stockpile: {
    name: "Stockpile",
    size: 2,
    cost: { sticks: 60 },
    buildTicks: seconds(20),
    hp: 250,
    pop: 0,
    dropoff: ["sticks", "tin", "shinies", "water", "grubs"],
    trains: [],
    blurb: "Drop-off for everything.",
  },
  garden: {
    name: "Garden",
    size: 2,
    cost: { sticks: 40, water: 20 },
    buildTicks: seconds(10),
    hp: 80,
    pop: 0,
    dropoff: [],
    trains: [],
    // Finite, like an AoE farm: when it's harvested out, plant another. Each
    // replanting costs water, so the billabong stays relevant all game.
    yields: { gives: "grubs", amount: 250 },
    blurb: "Grows grubs. Needs water.",
  },
};

/** Order of the build menu. */
export const BUILD_MENU = ["burrow", "stockpile", "garden", "den"];
