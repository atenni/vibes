import assert from "node:assert/strict";
import test from "node:test";
import { PACES, driftPhase, ease, wrap } from "./drift.mjs";

test("eases from 0 to 1 smoothly", () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.equal(ease(0.5), 0.5);
  assert.ok(ease(0.1) < 0.1 && ease(0.9) > 0.9);
});

test("holds, fades, then advances", () => {
  const pace = PACES[0];
  assert.deepEqual(driftPhase(0, pace), { phase: "hold", t: 0 });
  const mid = driftPhase(pace.hold + pace.fade / 2, pace);
  assert.equal(mid.phase, "fade");
  assert.equal(mid.t, 0.5);
  assert.equal(driftPhase(pace.hold + pace.fade, pace).phase, "next");
});

test("wraps indices in both directions", () => {
  assert.equal(wrap(-1, 5), 4);
  assert.equal(wrap(5, 5), 0);
  assert.equal(wrap(2, 5), 2);
});
