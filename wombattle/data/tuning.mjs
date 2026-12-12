// Tuning: every number that shapes how Wombattle plays lives here.
//
// Game design is mostly tuning. Mechanics decide *what* a player can do;
// numbers decide whether doing it is interesting. Keeping them in one file
// makes balance changes cheap, visible in diffs and easy to experiment with.
// Each value carries a comment on its *intent* so a future change can ask
// "does this still serve that purpose?" rather than "what was this for?".
//
// Units: the simulation never uses floats (see sim/fixed.mjs), so distances
// are in sub-tiles (TILE per tile), time is in ticks and resources are whole
// numbers. Helpers convert from human-friendly units at the point of
// definition so the intent stays readable.

/**
 * Simulation steps per second. RTS games tick slowly (AoE II used about 20,
 * StarCraft about 24 game frames, many lockstep games only 8-10 "turns")
 * because every tick must finish on the slowest machine and, in multiplayer,
 * arrive over the network. The renderer interpolates between ticks, so a low
 * rate still looks smooth. 10 Hz keeps the maths cheap on phones.
 */
export const TICKS_PER_SECOND = 10;

/**
 * Sub-tile units per tile. Positions are integers in these units: 256 gives
 * smooth movement (a slow unit still moves a few units per tick) with plenty
 * of headroom before integer maths loses precision.
 */
export const TILE = 256;

/** Converts tiles per second into sub-tiles per tick. */
export const tilesPerSecond = (tiles) =>
  Math.round((tiles * TILE) / TICKS_PER_SECOND);

/** Converts seconds into ticks. */
export const seconds = (s) => Math.round(s * TICKS_PER_SECOND);

/**
 * Resources the game knows about. Water only comes from the central
 * billabong. It exists to pull players towards a contested middle; if
 * playtesting shows it doesn't create decisions, remove it.
 */
export const RESOURCES = /** @type {const} */ ([
  "grubs",
  "sticks",
  "tin",
  "shinies",
  "water",
]);

/**
 * Opening stockpile. Generous enough to train a couple of workers and place a
 * first building straight away, so the first minute is about decisions
 * rather than waiting. Water starts at zero so reaching the billabong is an
 * early goal.
 */
export const STARTING_RESOURCES = {
  grubs: 200,
  sticks: 200,
  tin: 100,
  shinies: 50,
  water: 0,
};
