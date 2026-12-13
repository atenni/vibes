import assert from "node:assert/strict";
import test from "node:test";
import { interpretWheel } from "./wheel.mjs";

const wheel = (over) => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  metaKey: false,
  ...over,
});

test("two-finger scrolling pans in both directions", () => {
  assert.deepEqual(interpretWheel(wheel({ deltaY: 30 }), 800), {
    type: "pan",
    dx: -0,
    dy: -30,
  });
  assert.deepEqual(interpretWheel(wheel({ deltaX: -12, deltaY: 5 }), 800), {
    type: "pan",
    dx: 12,
    dy: -5,
  });
});

test("pinching (ctrlKey) zooms in and out", () => {
  const zoomIn = interpretWheel(wheel({ deltaY: -10, ctrlKey: true }), 800);
  const zoomOut = interpretWheel(wheel({ deltaY: 10, ctrlKey: true }), 800);
  assert.equal(zoomIn.type, "zoom");
  assert.ok(zoomIn.factor > 1 && zoomOut.factor < 1);
});

test("a ⌘ + mouse-wheel notch zooms by a moderate step", () => {
  const notch = interpretWheel(wheel({ deltaY: 100, metaKey: true }), 800);
  assert.equal(notch.type, "zoom");
  assert.ok(notch.factor > 0.7 && notch.factor < 0.85);
});

test("line-based wheels (Firefox) are scaled to pixels", () => {
  assert.deepEqual(interpretWheel(wheel({ deltaY: 3, deltaMode: 1 }), 800), {
    type: "pan",
    dx: -0,
    dy: -48,
  });
});

test("shift turns a vertical mouse wheel sideways", () => {
  assert.deepEqual(interpretWheel(wheel({ deltaY: 40, shiftKey: true }), 800), {
    type: "pan",
    dx: -40,
    dy: 0,
  });
});
