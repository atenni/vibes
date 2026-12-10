// Geometry for turning a pointer drag into whole reps. Pure, so Node tests it.

/** Clockwise angle in degrees (0–360) from 12 o'clock around (cx, cy). */
export function angleAt(cx, cy, x, y) {
  const degrees = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
  return ((degrees % 360) + 360) % 360;
}

/** Shortest signed turn from one angle to another, in (-180, 180]. */
export function shortestTurn(from, to) {
  let delta = (to - from) % 360;
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

/**
 * Reps for an accumulated rotation. Each rep needs a full detent in either
 * direction, so a small wobble around zero doesn't count.
 */
export function repsFor(rotation, perTurn) {
  return Math.trunc(rotation / (360 / perTurn)) || 0;
}

/**
 * Apply a turn to an accumulated rotation, stopping so the draft can never
 * remove more reps than were saved today (`floor`) or add more than `ceiling`.
 */
export function turn(rotation, delta, perTurn, floor, ceiling = Infinity) {
  const step = 360 / perTurn;
  const min = -floor * step;
  const max = ceiling * step;
  return Math.min(max, Math.max(min, rotation + delta));
}

/** Fraction of the dial's radius at which a pointer sits (0 centre, 1 edge). */
export function radialPosition(cx, cy, radius, x, y) {
  return Math.hypot(x - cx, y - cy) / radius;
}
