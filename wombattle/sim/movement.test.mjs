import assert from "node:assert/strict";
import test from "node:test";
import { TILE } from "../data/tuning.mjs";
import { T } from "../data/terrain.mjs";
import { formationSlots } from "./commands.mjs";
import { buildGrid, isOpen } from "./grid.mjs";
import { UNIT_RADIUS } from "./systems/movement.mjs";
import { step } from "./tick.mjs";
import { createWorld, spawnNode, spawnUnit } from "./world.mjs";

const centre = (t) => t * TILE + TILE / 2;

/** A small hand-made world: open grass with a wall of trees down column 5. */
function wallWorld() {
  const world = createWorld({
    seed: 1,
    map: { width: 12, height: 8 },
    players: [{ faction: "wombats" }],
  });
  world.map.terrain.fill(T.grass);
  for (let y = 0; y < 7; y++)
    spawnNode(world, { kind: "gum", x: centre(5), y: centre(y) });
  return world;
}

function runUntilIdle(world, units, maxTicks = 600) {
  for (let i = 0; i < maxTicks && units.some((u) => u.order); i++) step(world);
}

test("a unit walks round a wall of trees and never steps on one", () => {
  const world = wallWorld();
  const unit = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(2),
    y: centre(1),
  });
  const grid = buildGrid(world);
  step(world, [
    {
      tick: 0,
      player: 0,
      type: "move",
      units: [unit.id],
      x: centre(9),
      y: centre(1),
    },
  ]);
  for (let i = 0; i < 600 && unit.order; i++) {
    step(world);
    assert.ok(
      isOpen(grid, Math.floor(unit.x / TILE), Math.floor(unit.y / TILE)),
      "stood on a tree",
    );
  }
  assert.equal(unit.order, null);
  assert.deepEqual([unit.x, unit.y], [centre(9), centre(1)]);
});

test("tapping a tree sends the unit to the nearest open tile", () => {
  const world = wallWorld();
  const unit = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(2),
    y: centre(3),
  });
  step(world, [
    {
      tick: 0,
      player: 0,
      type: "move",
      units: [unit.id],
      x: centre(5),
      y: centre(3),
    },
  ]);
  runUntilIdle(world, [unit]);
  assert.equal(Math.abs(Math.floor(unit.x / TILE) - 5), 1);
});

test("a group gets separate destinations and ends up spread out", () => {
  const world = wallWorld();
  const units = [0, 1, 2, 3, 4].map((i) =>
    spawnUnit(world, {
      kind: "wombat",
      owner: 0,
      x: centre(1),
      y: centre(1 + i),
    }),
  );
  step(world, [
    {
      tick: 0,
      player: 0,
      type: "move",
      units: units.map((u) => u.id),
      x: centre(9),
      y: centre(4),
    },
  ]);
  runUntilIdle(world, units);
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const d = Math.hypot(units[i].x - units[j].x, units[i].y - units[j].y);
      assert.ok(d >= UNIT_RADIUS, `units ${i} and ${j} are stacked`);
    }
  }
});

test("units on the same spot are pushed apart", () => {
  const world = wallWorld();
  const a = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(2),
    y: centre(2),
  });
  const b = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(2),
    y: centre(2),
  });
  for (let i = 0; i < 20; i++) step(world);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > UNIT_RADIUS);
});

test("formation slots are distinct open tiles, nearest first", () => {
  const world = wallWorld();
  const grid = buildGrid(world);
  const slots = formationSlots(grid, centre(5), centre(3), 4);
  assert.equal(new Set(slots.map((s) => s.join())).size, 4);
  for (const [x, y] of slots)
    assert.ok(isOpen(grid, Math.floor(x / TILE), Math.floor(y / TILE)));
});

test("a walker gets past a worker standing in its way", () => {
  const world = createWorld({
    seed: 1,
    map: { width: 12, height: 6 },
    players: [{ faction: "wombats" }],
  });
  world.map.terrain.fill(T.grass);
  const tree = spawnNode(world, { kind: "gum", x: centre(5), y: centre(1) });
  const worker = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(5),
    y: centre(2),
  });
  // A fake "working" order: standing still beside the tree.
  worker.order = {
    type: "gather",
    phase: "work",
    target: tree.id,
    water: null,
    resource: "sticks",
    nodeKind: "gum",
    at: [5, 1],
    dropoff: 0,
    progress: 0,
    path: [],
  };
  worker.order.progress = -1e6; // never finishes a load during the test
  const walker = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(8),
    y: centre(2),
  });
  step(world, [
    {
      tick: 0,
      player: 0,
      type: "move",
      units: [walker.id],
      x: centre(1),
      y: centre(2),
    },
  ]);
  runUntilIdle(world, [walker], 300);
  assert.equal(walker.order, null, "walker is stuck");
  assert.ok(
    Math.abs(walker.x - centre(1)) < TILE &&
      Math.abs(walker.y - centre(2)) < TILE,
  );
});
