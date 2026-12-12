import assert from "node:assert/strict";
import test from "node:test";
import { createGestures, TAP_MAX_MS } from "./gestures.mjs";

function recorder() {
  const events = [];
  const handlers = {
    onTap: (x, y) => events.push(["tap", x, y]),
    onPan: (dx, dy) => events.push(["pan", dx, dy]),
    onZoom: (f, x, y) => events.push(["zoom", +f.toFixed(3), x, y]),
  };
  return { events, g: createGestures(handlers) };
}

test("a quick touch with a little wobble is a tap", () => {
  const { events, g } = recorder();
  g.down(1, 100, 100, 0);
  g.move(1, 104, 103);
  g.up(1, 104, 103, 120);
  assert.deepEqual(events, [["tap", 104, 103]]);
});

test("a long press is not a tap", () => {
  const { events, g } = recorder();
  g.down(1, 100, 100, 0);
  g.up(1, 100, 100, TAP_MAX_MS + 1);
  assert.deepEqual(events, []);
});

test("dragging pans, including the slop, and never taps", () => {
  const { events, g } = recorder();
  g.down(1, 100, 100, 0);
  g.move(1, 115, 100);
  g.move(1, 120, 90);
  g.up(1, 120, 90, 50);
  assert.deepEqual(events, [
    ["pan", 15, 0],
    ["pan", 5, -10],
  ]);
});

test("pinching zooms about the midpoint and lifting a finger doesn't tap", () => {
  const { events, g } = recorder();
  g.down(1, 100, 100, 0);
  g.down(2, 200, 100, 10);
  g.move(2, 300, 100);
  g.up(2, 300, 100, 60);
  g.up(1, 100, 100, 70);
  assert.deepEqual(events, [
    ["zoom", 2, 200, 100],
    ["pan", 50, 0],
  ]);
});

test("a new gesture after a drag can tap again", () => {
  const { events, g } = recorder();
  g.down(1, 0, 0, 0);
  g.move(1, 50, 0);
  g.up(1, 50, 0, 10);
  g.down(1, 10, 10, 1000);
  g.up(1, 10, 10, 1050);
  assert.deepEqual(events.at(-1), ["tap", 10, 10]);
});
