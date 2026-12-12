import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson, fnv1a, hashWorld } from "./hash.mjs";
import { startMatch } from "./match.mjs";

test("canonical JSON ignores key order", () => {
  assert.equal(
    canonicalJson({ b: 1, a: [2, { d: 3, c: null }] }),
    canonicalJson({ a: [2, { c: null, d: 3 }], b: 1 }),
  );
});

test("floats in the world fail loudly", () => {
  assert.throws(() => canonicalJson({ x: 0.5 }), /Non-integer/);
});

test("FNV-1a matches the reference value", () => {
  // Reference test vector for 32-bit FNV-1a.
  assert.equal(fnv1a("a"), "e40c292c");
  assert.equal(fnv1a(""), "811c9dc5");
});

test("any state change changes the hash", () => {
  const settings = {
    seed: 1,
    map: { width: 16, height: 16 },
    players: [{ faction: "wombats" }],
  };
  const world = startMatch(settings);
  const before = hashWorld(world);
  assert.equal(hashWorld(startMatch(settings)), before);
  world.entities[0].x += 1;
  assert.notEqual(hashWorld(world), before);
});
