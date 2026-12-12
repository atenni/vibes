// Seeded randomness that is part of the game state.
//
// Design note: randomness in a lockstep game must be *reproducible*. Every
// machine runs the same simulation from the same inputs, so every "random"
// roll must come out the same everywhere. That rules out Math.random(). We use
// a tiny PRNG (mulberry32) whose entire state is one 32-bit integer stored in
// the world. Saving the world saves the RNG, and replays reroll identically.
//
// Gameplay note: designers distinguish *input randomness* (a random map,
// decided before you act, which creates variety to plan around) from *output
// randomness* (a random miss after you act, which can feel unfair). Wombattle
// leans on input randomness: seeded maps, varied threat spawns, and few
// dice rolls in combat.
//
// These functions return integers only; see sim/fixed.mjs for why.

/** @typedef {{ state: number }} RngState */

/** @returns {RngState} */
export function createRng(seed) {
  return { state: seed >>> 0 };
}

/** Advances the generator and returns an unsigned 32-bit integer. */
export function nextU32(rng) {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/**
 * Integer in [0, n). Multiplying then dividing by 2^32 is exact in doubles
 * for n below 2^21, and avoids the bias of `nextU32() % n`.
 */
export function randInt(rng, n) {
  if (!Number.isInteger(n) || n <= 0 || n > 2 ** 21) {
    throw new RangeError(`randInt needs an integer in (0, 2^21], got ${n}`);
  }
  return Math.floor((nextU32(rng) * n) / 2 ** 32);
}

/** Integer in [lo, hi]. */
export function randRange(rng, lo, hi) {
  return lo + randInt(rng, hi - lo + 1);
}

/** True with probability `percent` / 100. */
export function chance(rng, percent) {
  return randInt(rng, 100) < percent;
}

/** A random element of a non-empty array. */
export function pick(rng, items) {
  return items[randInt(rng, items.length)];
}
