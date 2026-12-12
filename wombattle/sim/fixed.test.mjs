import assert from "node:assert/strict";
import test from "node:test";
import { clamp, dist, div, isqrt, stepTowards } from "./fixed.mjs";

test("isqrt floors exactly, including large values", () => {
  for (let n = 0; n < 2000; n++)
    assert.equal(isqrt(n), Math.floor(Math.sqrt(n)));
  assert.equal(isqrt(2 ** 50), 2 ** 25);
  assert.equal(isqrt(2 ** 50 - 1), 2 ** 25 - 1);
  assert.throws(() => isqrt(-1), RangeError);
});

test("div truncates towards zero; clamp bounds", () => {
  assert.equal(div(7, 2), 3);
  assert.equal(div(-7, 2), -3);
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(dist(0, 0, 3, 4), 5);
});

test("stepTowards moves by at most the step and lands exactly", () => {
  let pos = { x: 0, y: 0, arrived: false };
  let steps = 0;
  while (!pos.arrived) {
    const next = stepTowards(pos.x, pos.y, 1000, 700, 50);
    assert.ok(dist(pos.x, pos.y, next.x, next.y) <= 50);
    assert.ok(Number.isInteger(next.x) && Number.isInteger(next.y));
    pos = next;
    steps++;
    assert.ok(steps < 100, "never arrives");
  }
  assert.deepEqual([pos.x, pos.y], [1000, 700]);
});
