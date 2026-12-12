import assert from "node:assert/strict";
import test from "node:test";
import { createGestures, LONG_PRESS_MS, TAP_MAX_MS } from "./gestures.mjs";

function recorder() {
  const events = [];
  const handlers = {
    onTap: (x, y, kind) => events.push(["tap", x, y, kind]),
    onPan: (dx, dy) => events.push(["pan", dx, dy]),
    onZoom: (f, x, y) => events.push(["zoom", +f.toFixed(3), x, y]),
    onBox: (...r) => events.push(["box", ...r]),
    onBoxEnd: (...r) => events.push(["boxEnd", ...r]),
    onBoxCancel: () => events.push(["boxCancel"]),
  };
  return { events, g: createGestures(handlers) };
}

test("a quick touch with a little wobble is a context tap", () => {
  const { events, g } = recorder();
  g.down(1, 100, 100, 0);
  g.move(1, 104, 103);
  g.up(1, 104, 103, 120);
  assert.deepEqual(events, [["tap", 104, 103, "context"]]);
});

test("a slow touch is not a tap", () => {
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

test("holding still then dragging box-selects", () => {
  const { events, g } = recorder();
  g.down(1, 50, 50, 0);
  g.poll(LONG_PRESS_MS - 1);
  assert.deepEqual(events, []);
  g.poll(LONG_PRESS_MS);
  g.move(1, 150, 120);
  g.up(1, 150, 120, 900);
  assert.deepEqual(events, [
    ["box", 50, 50, 50, 50],
    ["box", 50, 50, 150, 120],
    ["boxEnd", 50, 50, 150, 120],
  ]);
});

test("a second finger cancels a box selection and pinches instead", () => {
  const { events, g } = recorder();
  g.down(1, 50, 50, 0);
  g.poll(LONG_PRESS_MS);
  g.down(2, 150, 50, 400);
  assert.deepEqual(events.at(-1), ["boxCancel"]);
});

test("mouse: left-drag boxes, right-click commands, left-click selects", () => {
  const { events, g } = recorder();
  g.down(1, 0, 0, 0, "mouse-left");
  g.move(1, 40, 30);
  g.up(1, 40, 30, 100);
  g.down(1, 5, 5, 200, "mouse-right");
  g.up(1, 5, 5, 250);
  g.down(1, 7, 7, 300, "mouse-left");
  g.up(1, 7, 7, 350);
  assert.deepEqual(events, [
    ["box", 0, 0, 40, 30],
    ["boxEnd", 0, 0, 40, 30],
    ["tap", 5, 5, "command"],
    ["tap", 7, 7, "select"],
  ]);
});

test("mouse: right-drag pans", () => {
  const { events, g } = recorder();
  g.down(1, 0, 0, 0, "mouse-right");
  g.move(1, 30, 0);
  g.up(1, 30, 0, 100);
  assert.deepEqual(events, [["pan", 30, 0]]);
});
