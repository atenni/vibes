// Drift timing: which colour is showing and how far through the fade it is.
// Pure, so the pacing can be tested without a browser.

export const PACES = [
  { id: "slow", label: "Slow", hold: 9000, fade: 4000 },
  { id: "calm", label: "Calm", hold: 5000, fade: 2600 },
  { id: "brisk", label: "Brisk", hold: 2200, fade: 1200 },
];

export const ORDERS = [
  { id: "spectrum", label: "Spectrum" },
  { id: "wander", label: "Wander" },
];

/** Smooth ease in and out (cubic). */
export const ease = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * Where Drift is `elapsed` ms after showing `index`: still holding, fading
 * towards the next colour (with eased progress 0–1), or ready to advance.
 */
export function driftPhase(elapsed, pace) {
  if (elapsed < pace.hold) return { phase: "hold", t: 0 };
  const into = elapsed - pace.hold;
  if (into < pace.fade) return { phase: "fade", t: ease(into / pace.fade) };
  return { phase: "next", t: 1 };
}

export const wrap = (index, length) => ((index % length) + length) % length;

/**
 * Which colour the caption names: the current one until halfway through the
 * fade, then the next. The caption changes once per colour, at that midpoint.
 */
export function captionIndex(index, { phase, t }, length) {
  const swapped = phase === "next" || (phase === "fade" && t >= 0.5);
  return wrap(swapped ? index + 1 : index, length);
}
