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
//
// Unit and building numbers (costs, build times, hit points) live with their
// definitions in data/factions.mjs and data/buildings.mjs.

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
 * billabong. It exists to pull players towards a contested middle: gardens
 * (renewable grubs) need it, and later the age-ups will too. If playtesting
 * shows it doesn't create decisions, remove it.
 */
export const RESOURCES = /** @type {const} */ ([
  "grubs",
  "sticks",
  "tin",
  "shinies",
  "water",
]);

/**
 * Opening stockpile. Enough to train a couple of workers and put up a burrow
 * and a stockpile straight away, so the first minute is about decisions
 * rather than waiting. Water starts at zero, so a trip to the billabong is
 * an early goal.
 */
export const STARTING_RESOURCES = {
  grubs: 200,
  sticks: 150,
  tin: 50,
  shinies: 0,
  water: 0,
};

// --- the economy -------------------------------------------------------------
//
// The gathering loop is: walk to a resource, work it, carry a load back to a
// drop-off, repeat. Income per worker is therefore
//
//   CARRY / (CARRY × work time per unit + round-trip walking time)
//
// so walking distance matters as much as gather speed. That single formula
// is why building drop-offs next to resources (and putting the Den near the
// grub logs) is the first skill an AoE player learns. Watch the walking.

/** How much a worker carries per trip. Larger loads mean fewer trips, so
 * distant resources are punished less. */
export const CARRY_CAPACITY = 10;

/**
 * Ticks of work to gather one unit of each resource. Valuable resources are
 * slower. Grubs from logs are quick (the early food rush); grubs from
 * gardens are slower, the price of being renewable.
 */
export const GATHER_TICKS = {
  grubs: seconds(0.6),
  sticks: seconds(0.7),
  tin: seconds(0.9),
  shinies: seconds(1.1),
  water: seconds(0.5),
};
export const GARDEN_GATHER_TICKS = seconds(0.9);

/**
 * When a resource runs out, workers look this far (in tiles) for another of
 * the same kind before giving up. Automating the obvious keeps attention on
 * real decisions, which matters doubly on a phone.
 */
export const RETARGET_RADIUS = 8;

/** Hard population ceiling. Small, so a phone screen stays readable and
 * every unit matters. */
export const MAX_POPULATION = 40;

/** Units a building can queue at once. */
export const MAX_QUEUE = 5;

// The race to opening night. Tin asks for food just as the player wants
// more workers; Neon pulls them away from home towards the billabong.
export const AGES = [
  { name: "Stick", cost: {} },
  { name: "Tin", cost: { grubs: 150, sticks: 200, tin: 100 } },
  {
    name: "Neon",
    cost: { grubs: 250, sticks: 400, tin: 250, shinies: 150, water: 100 },
  },
];
export const capacity = (age) => (age >= 1 ? 15 : CARRY_CAPACITY);
export const buildRate = (age) => (age >= 2 ? 2 : 1);

// A soft target, not a hard timeout: even a first run earns a time to beat.
export const MEDALS = [
  { name: "Gold", ticks: seconds(12 * 60) },
  { name: "Silver", ticks: seconds(16 * 60) },
  { name: "Bronze", ticks: seconds(20 * 60) },
];
export const SAMPLE_INTERVAL = seconds(15);
// Keep the finale active. Fresh deliveries for the opening party can
// shave up to a minute off the hold. No penalty for missing a delivery.
export const HOLD = seconds(120);
export const PARTY = { grubs: 60, water: 60, shinies: 45 };
export const BONUS = seconds(20);
