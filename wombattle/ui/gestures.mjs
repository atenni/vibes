// Gesture recognition: raw pointer events → player intentions.
//
// Design note: on a touchscreen the same finger does everything, so the game
// has to *guess* what a touch means, and guessing wrong feels awful. The
// rules, roughly what mobile strategy games settle on:
//
// | Touch                         | Means                          |
// | ----------------------------- | ------------------------------ |
// | quick tap                     | select, or command if units    |
// |                               | are selected (context action)  |
// | one-finger drag               | pan the map                    |
// | long press (hold still), drag | box select                     |
// | two fingers                   | pinch zoom + pan               |
//
// Mouse follows desktop RTS conventions instead: left-click selects,
// left-drag box-selects, right-click commands, right- or middle-drag pans.
//
// Small movements are ignored ("slop") because fingers wobble. Once a touch
// becomes a drag, pinch or box it can never turn back into a tap. The
// recogniser is pure: it takes coordinates and timestamps and calls handlers,
// so it's unit-tested in Node. The app calls `poll(time)` every frame so a
// long press can be recognised while the finger is still.

/** Movement allowed before a touch stops counting as a tap, in CSS pixels. */
export const TAP_SLOP = 10;
/** Longest press that still counts as a tap, in milliseconds. */
export const TAP_MAX_MS = 400;
/** Hold this long without moving to start a box selection. */
export const LONG_PRESS_MS = 350;

/**
 * @typedef {"touch" | "mouse-left" | "mouse-right" | "mouse-middle"} PointerKind
 *
 * @typedef {object} GestureHandlers
 * @property {(sx: number, sy: number, kind: "context" | "select" | "command") => void} onTap
 * @property {(dx: number, dy: number) => void} onPan
 * @property {(factor: number, sx: number, sy: number) => void} onZoom
 * @property {(x0: number, y0: number, x1: number, y1: number) => void} onBox
 *   Box selection in progress (screen pixels).
 * @property {(x0: number, y0: number, x1: number, y1: number) => void} onBoxEnd
 * @property {() => void} [onBoxCancel]
 * @property {(sx: number, sy: number) => void} [onLongPress]  Feedback cue.
 */

/** @param {GestureHandlers} handlers */
export function createGestures(handlers) {
  /** @typedef {{ x: number, y: number, startX: number, startY: number, startTime: number, kind: PointerKind }} Pointer */
  /** @type {Map<number, Pointer>} */
  const pointers = new Map();
  /** "pending" until the first pointer's intent is known. */
  let mode = /** @type {"pending" | "pan" | "pinch" | "box" | "done"} */ (
    "pending"
  );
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
  const only = () => /** @type {Pointer} */ (pointers.values().next().value);

  function startPinch() {
    const m = midpoint();
    pinchDistance = m.d;
    midX = m.x;
    midY = m.y;
  }

  function cancelBox() {
    if (mode === "box") handlers.onBoxCancel?.();
  }

  return {
    /**
     * @param {number} id @param {number} x @param {number} y
     * @param {number} time @param {PointerKind} [kind]
     */
    down(id, x, y, time, kind = "touch") {
      if (pointers.size === 0) mode = "pending";
      pointers.set(id, { x, y, startX: x, startY: y, startTime: time, kind });
      if (pointers.size === 2) {
        cancelBox();
        mode = "pinch";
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
      if (pointers.size === 2 && mode === "pinch") {
        const m = midpoint();
        if (pinchDistance > 0 && m.d > 0)
          handlers.onZoom(m.d / pinchDistance, m.x, m.y);
        handlers.onPan(m.x - midX, m.y - midY);
        pinchDistance = m.d;
        midX = m.x;
        midY = m.y;
        return;
      }
      if (pointers.size !== 1) return;
      const moved = Math.hypot(x - p.startX, y - p.startY) > TAP_SLOP;
      if (mode === "pending" && moved) {
        if (p.kind === "mouse-left") {
          mode = "box";
        } else {
          mode = "pan";
          // Catch up the movement absorbed by the slop so the map doesn't jump.
          handlers.onPan(x - p.startX, y - p.startY);
          return;
        }
      }
      if (mode === "pan") handlers.onPan(dx, dy);
      if (mode === "box") handlers.onBox(p.startX, p.startY, x, y);
    },

    up(id, x, y, time) {
      const p = pointers.get(id);
      if (!p) return;
      pointers.delete(id);
      if (mode === "box" && pointers.size === 0) {
        handlers.onBoxEnd(p.startX, p.startY, x, y);
        mode = "done";
        return;
      }
      const isTap =
        mode === "pending" &&
        pointers.size === 0 &&
        time - p.startTime <= TAP_MAX_MS &&
        Math.hypot(x - p.startX, y - p.startY) <= TAP_SLOP;
      if (isTap) {
        const kind =
          p.kind === "touch"
            ? "context"
            : p.kind === "mouse-right"
              ? "command"
              : "select";
        if (p.kind !== "mouse-middle") handlers.onTap(x, y, kind);
      }
      // Going from a pinch to one finger: keep panning without a jump.
      if (pointers.size === 1 && mode === "pinch") mode = "pan";
    },

    /** Call every frame: turns a still, held touch into a box selection. */
    poll(time) {
      if (mode !== "pending" || pointers.size !== 1) return;
      const p = only();
      if (p.kind !== "touch") return;
      if (time - p.startTime >= LONG_PRESS_MS) {
        mode = "box";
        handlers.onLongPress?.(p.x, p.y);
        handlers.onBox(p.startX, p.startY, p.x, p.y);
      }
    },

    cancel(id) {
      pointers.delete(id);
      cancelBox();
      mode = "done";
    },
  };
}
