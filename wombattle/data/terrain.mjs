// Terrain types. A tile's terrain decides whether units can walk on it and
// whether buildings can go on it. Colours live in the renderer, not here: the
// simulation must not care what anything looks like.
//
// Terrain ids are array indices stored in world.map.terrain, so only ever
// append to this list; reordering would change saved maps.

/**
 * @typedef {object} TerrainDef
 * @property {string} key
 * @property {boolean} walkable
 * @property {boolean} buildable
 */

/** @type {TerrainDef[]} */
export const TERRAIN = [
  { key: "grass", walkable: true, buildable: true },
  { key: "dry", walkable: true, buildable: true },
  { key: "dirt", walkable: true, buildable: true },
  { key: "sand", walkable: true, buildable: false },
  { key: "water", walkable: false, buildable: false },
  // Old roads from the abandoned town. They guarantee every base can reach
  // the billabong, and later may speed units up.
  { key: "road", walkable: true, buildable: false },
];

/** Terrain id by key, e.g. T.water === 4. */
export const T = Object.fromEntries(TERRAIN.map((t, id) => [t.key, id]));
