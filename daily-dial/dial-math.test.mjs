import assert from "node:assert/strict";
import { test } from "node:test";
import { angleAt, repsFor, shortestTurn, turn } from "./dial-math.mjs";

test("angleAt measures clockwise from 12 o'clock", () => {
  assert.equal(angleAt(0, 0, 0, -10), 0);
  assert.equal(angleAt(0, 0, 10, 0), 90);
  assert.equal(angleAt(0, 0, 0, 10), 180);
  assert.equal(angleAt(0, 0, -10, 0), 270);
});

test("shortestTurn wraps across 12 o'clock", () => {
  assert.equal(shortestTurn(350, 10), 20);
  assert.equal(shortestTurn(10, 350), -20);
  assert.equal(shortestTurn(90, 180), 90);
});

test("repsFor needs a full detent in either direction", () => {
  // 20 reps per turn: one rep every 18°.
  assert.equal(repsFor(17.9, 20), 0);
  assert.equal(repsFor(18, 20), 1);
  assert.equal(repsFor(-17.9, 20), 0);
  assert.equal(repsFor(-36, 20), -2);
  assert.equal(repsFor(720, 20), 40);
});

test("turn can't remove more than was saved", () => {
  assert.equal(turn(0, -100, 20, 2), -36);
  assert.equal(turn(0, 50, 20, 0), 50);
  assert.equal(turn(0, 50, 20, 0, 1), 18);
});
