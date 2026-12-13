// Gesture recognition: raw pointer events → player intentions.
//
// Design note: the best controls are the ones players already know. Rather
// than invent anything, Wombattle copies the most common conventions for
// each device, and makes both share one mental model: **a tap or click does
// the obvious thing to what's under it** (see ui/controller.mjs).
//
// Touch, as in mobile map and strategy games:
//
// | Touch                          | Means                              |
// | ------------------------------ | ---------------------------------- |
// | tap                            | primary action                     |
// | one-finger drag                | pan the map                        |
// | hold still, then drag          | box select                         |
// | two fingers                    | pinch zoom + pan                   |
//
// Mouse and trackpad, as in desktop apps (Finder, Figma, Google Maps):
//
// | Pointer                        | Means                              |
// | ------------------------------ | ---------------------------------- |
// | click                          | primary action                     |
// | right-click / two-finger tap   | secondary action (move)            |
// | drag                           | box select                         |
// | middle-drag, Space + drag      | pan the map                        |
//
// Scrolling and pinching on a trackpad arrive as wheel events and are
// handled in app.mjs, not here.
//
// Small movements are ignored ("slop") because fingers and trackpads wobble.
// Once a press becomes a drag, pinch or box it can never turn back into a
// tap. The recogniser is pure (it takes coordinates and timestamps and calls
// handlers), so it's unit-tested in Node. The app calls `poll(time)` every
// frame so a long press can be recognised while the finger is still.

/** Movement allowed before a press stops counting as a tap, in CSS pixels. */
export const TAP_SLOP = 10;
/** Longest touch that still counts as a tap, in milliseconds. Mouse clicks
 * have no limit: a slow click is still a click on desktop. */
export const TAP_MAX_MS = 400;
/** Hold a touch this long without moving to start a box selection. */
export const LONG_PRESS_MS = 350;

/**
 * How a press started:
 * - "touch": a finger.
 * - "primary": left mouse button or a trackpad click.
 * - "secondary": right button, two-finger trackpad tap, or Ctrl-click on a Mac.
 * - "pan": middle button, or primary while Space is held.
 *
 * @typedef {"touch" | "primary" | "secondary" | "pan"} PressKind
 *
 * @typedef {object} GestureHandlers
 * @property {(sx: number, sy: number, button: "primary" | "secondary", add: boolean) => void} onTap
 *   `add` is true when Shift, ⌘ or Ctrl was held: extend the selection.
 * @property {(dx: number, dy: number) => void} onPan
 * @property {(factor: number, sx: number, sy: number) => void} onZoom
 * @property {(x0: number, y0: number, x1: number, y1: number) => void} onBox
 *   Box selection in progress (screen pixels).
 * @property {(x0: number, y0: number, x1: number, y1: number, add: boolean) => void} onBoxEnd
 * @property {() => void} [onBoxCancel]
 * @property {(sx: number, sy: number) => void} [onLongPress]  Feedback cue.
 * @property {() => void} [onGestureEnd]  All pointers lifted.
 */

/** @param {GestureHandlers} handlers */
export function createGestures(handlers) {
  /** @typedef {{ x: number, y: number, startX: number, startY: number, startTime: number, kind: PressKind, add: boolean }} Pointer */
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
     * @param {number} time @param {PressKind} [kind] @param {boolean} [add]
     */
    down(id, x, y, time, kind = "touch", add = false) {
      if (pointers.size === 0) mode = "pending";
      pointers.set(id, {
        x,
        y,
        startX: x,
        startY: y,
        startTime: time,
        kind,
        add,
      });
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
        if (p.kind === "primary") {
          mode = "box";
        } else if (p.kind === "secondary") {
          // A right-drag has no meaning; just don't treat it as a click.
          mode = "done";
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
        handlers.onBoxEnd(p.startX, p.startY, x, y, p.add);
        mode = "done";
      } else if (mode === "pending" && pointers.size === 0) {
        const quick = p.kind !== "touch" || time - p.startTime <= TAP_MAX_MS;
        const still = Math.hypot(x - p.startX, y - p.startY) <= TAP_SLOP;
        if (quick && still && p.kind !== "pan") {
          handlers.onTap(
            x,
            y,
            p.kind === "secondary" ? "secondary" : "primary",
            p.add,
          );
        }
      }
      // Going from a pinch to one finger: keep panning without a jump.
      if (pointers.size === 1 && mode === "pinch") mode = "pan";
      if (pointers.size === 0) handlers.onGestureEnd?.();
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
      if (pointers.size === 0) handlers.onGestureEnd?.();
    },

    /** True while a pan or pinch is in progress, for the cursor. */
    get panning() {
      return mode === "pan" || mode === "pinch";
    },
  };
}
