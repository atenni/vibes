// Integer maths for the simulation.
//
// Why no floats? In lockstep multiplayer every machine must reach the *exact*
// same state, bit for bit, or the games silently drift apart (a "desync").
// Basic floating-point arithmetic is deterministic in JavaScript, but
// Math.sin, Math.cos, Math.atan2, Math.pow and friends are only approximated,
// and engines may differ in the last bit. One differing bit in one unit's
// position can snowball into a different battle a minute later.
//
// The classic fix (used by AoE, StarCraft and most lockstep RTS games) is
// fixed-point or integer maths. We store positions as integers in sub-tile
// units (TILE per tile) and only use +, -, *, integer division and the
// integer square root below. All stay exactly representable while values stay
// below 2^53, which is far beyond any map size.

/** Integer division, rounding towards zero like C's `/`. */
export function div(a, b) {
  return Math.trunc(a / b);
}

/** Clamps `n` to [lo, hi]. */
export function clamp(n, lo, hi) {
  return n < lo ? lo : n > hi ? hi : n;
}

/** Floor of the square root of a non-negative integer (Newton's method). */
export function isqrt(n) {
  if (n < 0) throw new RangeError("isqrt of a negative number");
  if (n < 2) return n;
  let x = n;
  let y = Math.floor((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.floor((x + Math.floor(n / x)) / 2);
  }
  return x;
}

/** Squared distance. Compare squared distances to avoid square roots. */
export function dist2(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

/** Distance, rounded down. */
export function dist(ax, ay, bx, by) {
  return isqrt(dist2(ax, ay, bx, by));
}

/**
 * Moves from (x, y) towards (tx, ty) by at most `step`. Returns the new
 * position and whether the target was reached. Snapping on the final step
 * means a unit always lands exactly on its target instead of oscillating.
 */
export function stepTowards(x, y, tx, ty, step) {
  const dx = tx - x;
  const dy = ty - y;
  const d = isqrt(dx * dx + dy * dy);
  if (d <= step) return { x: tx, y: ty, arrived: true };
  return { x: x + div(dx * step, d), y: y + div(dy * step, d), arrived: false };
}
