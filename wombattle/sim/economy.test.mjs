// Economy tests run on small hand-built worlds, so every distance and
// timing is obvious from the setup.

import assert from "node:assert/strict";
import test from "node:test";
import { BUILDINGS } from "../data/buildings.mjs";
import { unitDef } from "../data/factions.mjs";
import { RESOURCE_NODES } from "../data/resources.mjs";
import { T } from "../data/terrain.mjs";
import {
  CARRY_CAPACITY,
  MAX_QUEUE,
  STARTING_RESOURCES,
  TILE,
} from "../data/tuning.mjs";
import { population } from "./players.mjs";
import { step } from "./tick.mjs";
import {
  createWorld,
  getEntity,
  spawnBuilding,
  spawnNode,
  spawnUnit,
} from "./world.mjs";

const centre = (t) => t * TILE + TILE / 2;

/** 16 × 12 grass with a finished Den at (1, 1) and one wombat beside it. */
function setup() {
  const world = createWorld({
    seed: 1,
    map: { width: 16, height: 12 },
    players: [{ faction: "wombats" }, { faction: "wombats" }],
  });
  world.map.terrain.fill(T.grass);
  const den = spawnBuilding(world, {
    kind: "den",
    owner: 0,
    tx: 1,
    ty: 1,
    done: true,
  });
  const wombat = spawnUnit(world, {
    kind: "wombat",
    owner: 0,
    x: centre(4),
    y: centre(2),
  });
  return { world, den, wombat, player: world.players[0] };
}

/** Runs ticks, issuing `commands` on the first one. */
function run(world, ticks, commands = []) {
  step(
    world,
    commands.map((c) => ({ tick: world.tick, player: 0, ...c })),
  );
  for (let i = 1; i < ticks; i++) step(world);
}

test("a worker gathers, carries a full load home and banks it", () => {
  const { world, wombat, player } = setup();
  const tree = spawnNode(world, { kind: "gum", x: centre(9), y: centre(2) });
  const before = player.resources.sticks;
  run(world, 10, [{ type: "gather", units: [wombat.id], target: tree.id }]);
  assert.equal(wombat.order.type, "gather");
  // Enough time for a few round trips.
  run(world, 600);
  const banked = player.resources.sticks - before;
  assert.ok(banked >= CARRY_CAPACITY * 2, `banked only ${banked}`);
  assert.equal(banked % CARRY_CAPACITY, 0, "only whole loads are banked");
  assert.equal(player.stats.gathered.sticks, banked);
  assert.equal(
    tree.amount,
    RESOURCE_NODES.gum.amount - banked - wombat.carried,
  );
});

test("a closer drop-off means more income per minute", () => {
  const income = (withStockpile) => {
    const { world, wombat, player } = setup();
    const tree = spawnNode(world, { kind: "gum", x: centre(14), y: centre(9) });
    if (withStockpile)
      spawnBuilding(world, {
        kind: "stockpile",
        owner: 0,
        tx: 12,
        ty: 9,
        done: true,
      });
    const before = player.resources.sticks;
    run(world, 1200, [{ type: "gather", units: [wombat.id], target: tree.id }]);
    return player.resources.sticks - before;
  };
  const far = income(false);
  const near = income(true);
  assert.ok(near > far * 1.4, `stockpile should pay off: ${far} → ${near}`);
});

test("when a node runs out, workers move on to the nearest similar one", () => {
  const { world, wombat } = setup();
  const small = spawnNode(world, { kind: "gum", x: centre(7), y: centre(2) });
  small.amount = 3;
  const next = spawnNode(world, { kind: "gum", x: centre(8), y: centre(5) });
  run(world, 400, [{ type: "gather", units: [wombat.id], target: small.id }]);
  assert.equal(
    getEntity(world, small.id),
    undefined,
    "depleted node is removed",
  );
  assert.ok(
    next.amount < RESOURCE_NODES.gum.amount,
    "moved on to the next tree",
  );
});

test("tapping the middle of the billabong fetches water from the nearest shore", () => {
  const { world, wombat, player } = setup();
  for (let y = 0; y < 12; y++)
    for (let x = 9; x < 14; x++) world.map.terrain[y * 16 + x] = T.water;
  run(world, 600, [
    { type: "gather", units: [wombat.id], x: centre(11), y: centre(5) },
  ]);
  assert.equal(wombat.order?.resource, "water");
  assert.deepEqual(wombat.order.water, [9, 5], "nearest shore tile to the tap");
  assert.ok(player.resources.water >= CARRY_CAPACITY);
});

test("water comes from the billabong", () => {
  const { world, wombat, player } = setup();
  for (let y = 0; y < 12; y++) world.map.terrain[y * 16 + 10] = T.water;
  run(world, 600, [
    { type: "gather", units: [wombat.id], x: centre(10), y: centre(4) },
  ]);
  assert.ok(player.resources.water >= CARRY_CAPACITY);
});

test("switching resource drops what a worker was carrying", () => {
  const { world, wombat } = setup();
  const tree = spawnNode(world, { kind: "gum", x: centre(6), y: centre(2) });
  const log = spawnNode(world, { kind: "grubLog", x: centre(6), y: centre(5) });
  run(world, 60, [{ type: "gather", units: [wombat.id], target: tree.id }]);
  assert.equal(wombat.carry, "sticks");
  assert.ok(wombat.carried > 0);
  run(world, 1, [{ type: "gather", units: [wombat.id], target: log.id }]);
  assert.equal(wombat.carried, 0);
});

test("building: pay up front, workers build, two builders are twice as fast", () => {
  const buildTime = (builders) => {
    const { world, wombat, player } = setup();
    const ids = [wombat.id];
    for (let i = 1; i < builders; i++) {
      ids.push(
        spawnUnit(world, {
          kind: "wombat",
          owner: 0,
          x: centre(4 + i),
          y: centre(2),
        }).id,
      );
    }
    const sticks = player.resources.sticks;
    run(world, 1, [
      { type: "build", units: ids, kind: "burrow", tx: 6, ty: 6 },
    ]);
    assert.equal(
      player.resources.sticks,
      sticks - BUILDINGS.burrow.cost.sticks,
    );
    const burrow = world.entities.find((e) => e.kind === "burrow");
    assert.equal(burrow.done, false);
    let ticks = 1;
    while (!burrow.done && ticks < 2000) {
      step(world);
      ticks++;
    }
    assert.ok(burrow.done);
    assert.equal(burrow.hp, BUILDINGS.burrow.hp);
    return ticks;
  };
  const one = buildTime(1);
  const two = buildTime(2);
  // Walking time is the same, so the saving is about half the build time.
  assert.ok(
    one - two > BUILDINGS.burrow.buildTicks * 0.4,
    `one ${one}, two ${two}`,
  );
});

test("placement is validated: terrain, obstacles, units and money", () => {
  const { world, wombat, player } = setup();
  spawnNode(world, { kind: "gum", x: centre(8), y: centre(8) });
  world.map.terrain[3 * 16 + 12] = T.water;
  const cases = [
    [{ tx: 7, ty: 7 }, /in the way/], // the tree
    [{ tx: 11, ty: 2 }, /water/],
    [{ tx: 15, ty: 5 }, /off the map/],
    [{ tx: 3, ty: 1 }, /in the way/], // the den
    [{ tx: 4, ty: 2 }, /in the way/], // the wombat
  ];
  for (const [where, reason] of cases) {
    const [rejected] = step(world, [
      {
        tick: world.tick,
        player: 0,
        type: "build",
        units: [wombat.id],
        kind: "burrow",
        ...where,
      },
    ]);
    assert.match(rejected?.reason ?? "accepted", reason, JSON.stringify(where));
  }
  player.resources.sticks = 0;
  const [poor] = step(world, [
    {
      tick: world.tick,
      player: 0,
      type: "build",
      units: [wombat.id],
      kind: "burrow",
      tx: 10,
      ty: 8,
    },
  ]);
  assert.match(poor.reason, /afford/);
});

test("training: pay, wait, spawn beside the building, respect housing", () => {
  const { world, den, player } = setup();
  const grubs = player.resources.grubs;
  run(world, 1, [{ type: "train", building: den.id, kind: "wombat" }]);
  assert.equal(player.resources.grubs, grubs - unitDef("wombat").cost.grubs);
  assert.equal(population(world, 0).used, 1);
  run(world, unitDef("wombat").trainTicks + 1);
  assert.equal(population(world, 0).used, 2);
  assert.equal(den.queue.length, 0);

  // Fill the housing: the Den houses 5, so the 6th waits until a Burrow.
  player.resources.grubs = 10000;
  for (let i = 0; i < 3; i++)
    run(world, 1, [{ type: "train", building: den.id, kind: "wombat" }]);
  run(world, unitDef("wombat").trainTicks * 3 + 5);
  assert.deepEqual(population(world, 0), { used: 5, cap: 5 });
  run(world, 1, [{ type: "train", building: den.id, kind: "wombat" }]);
  run(world, unitDef("wombat").trainTicks + 10);
  assert.equal(population(world, 0).used, 5, "housed: training waits");
  assert.equal(den.queue.length, 1);
  spawnBuilding(world, { kind: "burrow", owner: 0, tx: 10, ty: 8, done: true });
  run(world, 2);
  assert.equal(population(world, 0).used, 6, "a burrow lets it out");
});

test("the queue is capped and cancelling refunds", () => {
  const { world, den, player } = setup();
  player.resources.grubs = 10000;
  const commands = Array.from({ length: MAX_QUEUE + 1 }, () => ({
    tick: 0,
    player: 0,
    type: "train",
    building: den.id,
    kind: "wombat",
  }));
  const rejected = step(world, commands);
  assert.equal(rejected.length, 1);
  assert.match(rejected[0].reason, /full/);
  const before = player.resources.grubs;
  run(world, 1, [{ type: "cancel", building: den.id, index: 2 }]);
  assert.equal(den.queue.length, MAX_QUEUE - 1);
  assert.equal(player.resources.grubs, before + unitDef("wombat").cost.grubs);
});

test("a rally point on a resource sends new workers straight to work", () => {
  const { world, den, player } = setup();
  const tree = spawnNode(world, { kind: "gum", x: centre(9), y: centre(6) });
  run(world, 1, [
    { type: "rally", building: den.id, x: tree.x, y: tree.y, target: tree.id },
    { type: "train", building: den.id, kind: "wombat" },
  ]);
  run(world, unitDef("wombat").trainTicks + 2);
  const fresh = world.entities.filter((e) => e.type === "unit").at(-1);
  assert.equal(fresh.order?.type, "gather");
  assert.equal(fresh.order.target, tree.id);
  assert.equal(
    player.resources.grubs,
    STARTING_RESOURCES.grubs - unitDef("wombat").cost.grubs,
  );
});

test("a finished garden is farmed by its builder and runs out", () => {
  const { world, wombat, player } = setup();
  player.resources.water = 100;
  run(world, 1, [
    { type: "build", units: [wombat.id], kind: "garden", tx: 5, ty: 5 },
  ]);
  const garden = world.entities.find((e) => e.kind === "garden");
  run(world, BUILDINGS.garden.buildTicks + 100);
  assert.ok(garden.done);
  assert.equal(wombat.order?.type, "gather");
  assert.equal(wombat.order.target, garden.id);
  garden.amount = 2;
  run(world, 200);
  assert.equal(getEntity(world, garden.id), undefined, "harvested out");
});

test("you can't gather from, train in or rally someone else's building", () => {
  const { world, wombat } = setup();
  const theirs = spawnBuilding(world, {
    kind: "garden",
    owner: 1,
    tx: 10,
    ty: 8,
    done: true,
  });
  const theirDen = spawnBuilding(world, {
    kind: "den",
    owner: 1,
    tx: 12,
    ty: 1,
    done: true,
  });
  const rejected = step(world, [
    {
      tick: 0,
      player: 0,
      type: "gather",
      units: [wombat.id],
      target: theirs.id,
    },
    {
      tick: 0,
      player: 0,
      type: "train",
      building: theirDen.id,
      kind: "wombat",
    },
    { tick: 0, player: 0, type: "rally", building: theirDen.id, x: 0, y: 0 },
  ]);
  assert.equal(rejected.length, 3);
});

test("a gatherer who stops to build goes back to gathering afterwards", () => {
  const { world, wombat } = setup();
  const tree = spawnNode(world, { kind: "gum", x: centre(9), y: centre(2) });
  run(world, 40, [{ type: "gather", units: [wombat.id], target: tree.id }]);
  run(world, 1, [
    { type: "build", units: [wombat.id], kind: "burrow", tx: 6, ty: 6 },
  ]);
  assert.equal(wombat.order.type, "build");
  run(world, BUILDINGS.burrow.buildTicks + 100);
  assert.ok(world.entities.find((e) => e.kind === "burrow").done);
  assert.equal(wombat.order?.type, "gather");
  assert.equal(wombat.order.target, tree.id);
});
