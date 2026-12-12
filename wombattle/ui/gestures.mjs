// Gesture recognition: raw pointer events → player intentions.
//
// Design note: on a touchscreen the same finger does everything, so the game
// has to *guess* what a touch means, and guessing wrong feels awful. The
// usual rules, which this module implements:
//
// - **Tap**: down and up quickly without moving far. Small movements are
//   ignored ("slop"), because fingers wobble.
// - **Drag**: one finger moving beyond the slop pans the map. Once a touch
//   is a drag it can never become a tap.
// - **Pinch**: two fingers zoom about their midpoint and pan as the midpoint
//   moves. Lifting one finger never turns the rest into a tap.
//
// Mouse and pen arrive through the same Pointer Events, so desktop gets
// click-to-tap and drag-to-pan for free. The recogniser is pure (it takes
// coordinates and timestamps), so it's unit-tested in Node.

/** Movement allowed before a touch stops counting as a tap, in CSS pixels. */
export const TAP_SLOP = 10;
/** Longest press that still counts as a tap, in milliseconds. */
export const TAP_MAX_MS = 400;

/**
 * @typedef {object} GestureHandlers
 * @property {(sx: number, sy: number) => void} onTap
 * @property {(dx: number, dy: number) => void} onPan
 * @property {(factor: number, sx: number, sy: number) => void} onZoom
 */

/** @param {GestureHandlers} handlers */
export function createGestures(handlers) {
  /** @type {Map<number, { x: number, y: number, startX: number, startY: number, startTime: number }>} */
  const pointers = new Map();
  /** True once the current gesture has become a drag or pinch. */
  let committed = false;
  let pinchDistance = 0;
  let midX = 0;
  let midY = 0;

  const midpoint = () => {
    const [a, b] = [...pointers.values()];
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };

  function startPinch() {
    const m = midpoint();
    pinchDistance = m.d;
    midX = m.x;
    midY = m.y;
  }

  return {
    down(id, x, y, time) {
      if (pointers.size === 0) committed = false;
      pointers.set(id, { x, y, startX: x, startY: y, startTime: time });
      if (pointers.size === 2) {
        committed = true;
        startPinch();
      }
    },

    move(id, x, y) {
      const p = pointers.get(id);
      if (!p) return;
      const dx = x - p.x;
      const dy = y - p.y;
      p.x = x;
      p.y = y;
      if (pointers.size === 1) {
        if (!committed && Math.hypot(x - p.startX, y - p.startY) > TAP_SLOP) {
          committed = true;
          // Catch up the movement absorbed by the slop so the map doesn't jump.
          handlers.onPan(x - p.startX, y - p.startY);
          return;
        }
        if (committed) handlers.onPan(dx, dy);
      } else if (pointers.size === 2) {
        const m = midpoint();
        if (pinchDistance > 0 && m.d > 0)
          handlers.onZoom(m.d / pinchDistance, m.x, m.y);
        handlers.onPan(m.x - midX, m.y - midY);
        pinchDistance = m.d;
        midX = m.x;
        midY = m.y;
      }
    },

    up(id, x, y, time) {
      const p = pointers.get(id);
      if (!p) return;
      pointers.delete(id);
      const isTap =
        !committed &&
        pointers.size === 0 &&
        time - p.startTime <= TAP_MAX_MS &&
        Math.hypot(x - p.startX, y - p.startY) <= TAP_SLOP;
      if (isTap) handlers.onTap(x, y);
      // Going from two fingers to one: the remaining finger keeps panning
      // without a jump.
      if (pointers.size === 2) startPinch();
    },

    cancel(id) {
      pointers.delete(id);
      committed = true;
    },
  };
}
