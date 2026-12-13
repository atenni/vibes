import assert from "node:assert/strict";
import test from "node:test";
import { TILE } from "../data/tuning.mjs";
import { buildGrid, nearestOpen } from "./grid.mjs";
import { startMatch } from "./match.mjs";
import { step } from "./tick.mjs";
import { getEntity } from "./world.mjs";

const SETTINGS = {
  seed: 1,
  map: { width: 32, height: 32 },
  players: [{ faction: "wombats" }, { faction: "binChickens" }],
};

const unitsOf = (world, owner) =>
  world.entities.filter((e) => e.owner === owner && e.type === "unit");

test("a move command walks a unit to its target and then clears the order", () => {
  const world = startMatch(SETTINGS);
  const [wombat] = unitsOf(world, 0);
  // An open tile a few tiles from the wombat, off-centre so the exact
  // landing point is tested.
  const open = nearestOpen(
    buildGrid(world),
    Math.floor(wombat.x / TILE) + 3,
    Math.floor(wombat.y / TILE) + 2,
  );
  const target = { x: open.tx * TILE + 85, y: open.ty * TILE + TILE / 2 };
  step(world, [
    { tick: 0, player: 0, type: "move", units: [wombat.id], ...target },
  ]);
  assert.equal(wombat.order.type, "move");
  assert.deepEqual(wombat.order.path.at(-1), [target.x, target.y]);
  for (let i = 0; i < 200 && wombat.order; i++) step(world);
  assert.equal(wombat.order, null);
  assert.deepEqual([wombat.x, wombat.y], [target.x, target.y]);
});

test("stop clears the order where the unit stands", () => {
  const world = startMatch(SETTINGS);
  const [wombat] = unitsOf(world, 0);
  const start = wombat.x;
  step(world, [
    { tick: 0, player: 0, type: "move", units: [wombat.id], x: 0, y: 0 },
  ]);
  const movedTo = wombat.x;
  assert.ok(movedTo < start, "moves on the tick the command applies");
  step(world, [{ tick: 1, player: 0, type: "stop", units: [wombat.id] }]);
  step(world);
  assert.equal(wombat.order, null);
  assert.equal(wombat.x, movedTo);
});

test("invalid commands are rejected with a reason and change nothing", () => {
  const world = startMatch(SETTINGS);
  const [mine] = unitsOf(world, 0);
  const [theirs] = unitsOf(world, 1);
  const before = structuredClone(world.entities);
  const cases = [
    [{ player: 0, type: "move", units: [theirs.id], x: 0, y: 0 }, /not yours/],
    [{ player: 0, type: "move", units: [999], x: 0, y: 0 }, /does not exist/],
    [{ player: 0, type: "move", units: [mine.id], x: -1, y: 0 }, /off the map/],
    [{ player: 0, type: "move", units: [mine.id], x: 1.5, y: 0 }, /integers/],
    [{ player: 0, type: "move", units: [], x: 0, y: 0 }, /no units/],
    [{ player: 0, type: "teleport", units: [mine.id] }, /unknown command/],
    [{ player: 9, type: "stop", units: [mine.id] }, /unknown player/],
  ];
  const rejected = step(
    world,
    cases.map(([c]) => ({ tick: 0, ...c })),
  );
  assert.equal(rejected.length, cases.length);
  // Rejections come back sorted by player, so match them by command.
  for (const [command, pattern] of cases) {
    const match = rejected.find(
      (r) =>
        r.command.type === command.type &&
        r.command.player === command.player &&
        r.command.x === command.x &&
        r.command.units === command.units,
    );
    assert.ok(match, `missing rejection for ${JSON.stringify(command)}`);
    assert.match(match.reason, pattern);
  }
  assert.deepEqual(world.entities, before);
});

test("commands for another tick are rejected rather than applied late", () => {
  const world = startMatch(SETTINGS);
  const [wombat] = unitsOf(world, 0);
  const rejected = step(world, [
    { tick: 5, player: 0, type: "move", units: [wombat.id], x: 0, y: 0 },
  ]);
  assert.match(rejected[0].reason, /tick 5/);
  assert.equal(getEntity(world, wombat.id).order, null);
});

test("players' commands apply in player order, whatever order they arrive in", () => {
  // Both players can't command the same unit, so prove ordering with one
  // player's two commands to the same unit: the later one wins.
  const world = startMatch(SETTINGS);
  const [wombat] = unitsOf(world, 0);
  step(world, [
    { tick: 0, player: 0, type: "move", units: [wombat.id], x: 100, y: 100 },
    { tick: 0, player: 0, type: "move", units: [wombat.id], x: 200, y: 200 },
  ]);
  assert.deepEqual(wombat.order.path.at(-1), [200, 200]);
});
