import assert from "node:assert/strict";
import test from "node:test";
import {
  chance,
  createRng,
  nextU32,
  pick,
  randInt,
  randRange,
} from "./rng.mjs";

test("the same seed gives the same sequence", () => {
  const a = createRng(42);
  const b = createRng(42);
  for (let i = 0; i < 1000; i++) assert.equal(nextU32(a), nextU32(b));
  assert.notEqual(nextU32(createRng(1)), nextU32(createRng(2)));
});

test("the sequence is pinned, so a rule change can't silently alter it", () => {
  // If this fails, every saved replay is invalid: bump SIM_VERSION.
  const rng = createRng(2026);
  assert.deepEqual(
    Array.from({ length: 4 }, () => nextU32(rng)),
    [1955961175, 1324980858, 2839649622, 2656330836],
  );
});

test("state is plain data and survives a JSON round trip", () => {
  const rng = createRng(7);
  nextU32(rng);
  const copy = JSON.parse(JSON.stringify(rng));
  assert.equal(nextU32(copy), nextU32(rng));
});

test("helpers stay in range and return integers", () => {
  const rng = createRng(3);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const n = randInt(rng, 6);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 6);
    seen.add(n);
    const r = randRange(rng, -3, 3);
    assert.ok(r >= -3 && r <= 3);
  }
  assert.equal(seen.size, 6);
  assert.equal(chance(rng, 0), false);
  assert.equal(chance(rng, 100), true);
  assert.equal(pick(rng, ["only"]), "only");
  assert.throws(() => randInt(rng, 0), RangeError);
  assert.throws(() => randInt(rng, 1.5), RangeError);
});
