// Exercise progression through the same commands as a replay. Small fixtures
// let us check the exact tick of a milestone, not just eventual victory.
import assert from "node:assert/strict";
import test from "node:test";
import { BUILDINGS } from "../data/buildings.mjs";
import { T } from "../data/terrain.mjs";
import {
  AGES,
  BONUS,
  HOLD,
  PARTY,
  SAMPLE_INTERVAL,
  TILE,
  RESOURCES,
} from "../data/tuning.mjs";
import { createWorld, spawnUnit, getEntity, removeEntity } from "./world.mjs";
import { step } from "./tick.mjs";
import { remaining, deliveries } from "./systems/victory.mjs";

function setup() {
  const w = createWorld({
    seed: 42,
    map: { width: 10, height: 10 },
    players: [{ faction: "wombats" }],
  });
  w.map.terrain.fill(T.grass);
  const p = w.players[0];
  const u = spawnUnit(w, {
    owner: 0,
    kind: "wombat",
    x: 2.5 * TILE,
    y: 3.5 * TILE,
  });
  const build = { type: "build", units: [u.id], kind: "banana", tx: 3, ty: 3 };
  const run = (...orders) =>
    step(
      w,
      orders.map((order) => ({ ...order, player: 0, tick: w.tick })),
    );
  return { w, p, build, run };
}
const tin = { type: "advance", age: 1 };
const neon = { type: "advance", age: 2 };
function stocked() {
  const fixture = setup();
  for (const r of RESOURCES) fixture.p.resources[r] = 5000;
  return fixture;
}

test("age-ups must be affordable, sequential and paid once, even on double-tap", () => {
  const { p, run } = setup();
  assert.equal(run(neon, tin).length, 2);
  assert.equal(p.age, 0);
  Object.assign(p.resources, AGES[1].cost);
  assert.equal(run(tin, tin).length, 1);
  assert.equal(p.age, 1);
  assert.deepEqual(p.stats.ages, [0, 2]);
  for (const [key, amount] of Object.entries(AGES[1].cost)) {
    assert.equal(p.stats.spent[key], amount);
    assert.equal(p.resources[key], 0);
  }
});

test("only one landmark, only in Neon, with double build rate", () => {
  const { w, p, build, run } = stocked();
  assert.equal(run(build, tin, build).length, 2);
  assert.equal(p.landmark, 0);
  assert.deepEqual(run(neon, build), []);
  assert.equal(getEntity(w, p.landmark).progress, 2);
  assert.equal(run({ ...build, tx: 6 })[0].reason, "already placed");
  assert.equal(p.party, null);
});

function opening() {
  const fixture = stocked();
  const { w, p, build, run } = fixture;
  p.stats.gathered.water = 100;
  assert.deepEqual(run(tin, neon, build), []);
  getEntity(w, p.landmark).progress = BUILDINGS.banana.buildTicks - 2;
  run();
  assert.equal(p.party.start, w.tick);
  return fixture;
}

test("only fresh deliveries count, one bonus per supply, win on the exact tick and freeze", () => {
  const { w, p, run } = opening();
  assert.equal(remaining(p, w.tick), HOLD);
  assert.ok(deliveries(p).every((d) => d.amount === 0));
  for (const [key, goal] of Object.entries(PARTY))
    p.stats.gathered[key] += 2 * goal;
  const duration = HOLD - BONUS * Object.keys(PARTY).length;
  for (let i = 1; i < duration; i++) run();
  assert.equal(w.winner, null);
  assert.equal(remaining(p, w.tick), 1);
  run();
  assert.equal(w.winner, 0);
  const end = structuredClone(w);
  assert.equal(run(tin)[0].reason, "match over");
  assert.deepEqual(w, end);
});

test("without deliveries the full hold still wins", () => {
  const { w, run } = opening();
  for (let i = 1; i < HOLD; i++) run();
  assert.equal(w.winner, null);
  run();
  assert.equal(w.winner, 0);
});

test("losing the landmark ends the party and allows rebuilding", () => {
  const { w, p, run, build } = opening();
  removeEntity(w, p.landmark);
  run();
  assert.equal(p.party, null);
  assert.deepEqual(run(build), []);
});

test("worker idle ticks accumulate and bank snapshots do not alias the live resources", () => {
  const { p, run } = setup();
  for (let i = 0; i < SAMPLE_INTERVAL; i++) run();
  assert.equal(p.stats.idle, SAMPLE_INTERVAL);
  assert.equal(p.stats.history.length, 2);
  const before = p.resources.sticks;
  p.resources.sticks++;
  assert.equal(p.stats.history[1].sticks, before);
});
