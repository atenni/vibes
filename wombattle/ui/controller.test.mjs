import assert from "node:assert/strict";
import test from "node:test";
import { T } from "../data/terrain.mjs";
import { createWorld, spawnNode, spawnUnit } from "../sim/world.mjs";
import {
  emptySelection,
  pruneSelection,
  resolveBox,
  resolveTap,
  selectAll,
} from "./controller.mjs";

function setup() {
  const world = createWorld({
    seed: 1,
    map: { width: 10, height: 10 },
    players: [{ faction: "wombats" }, { faction: "binChickens" }],
  });
  world.map.terrain.fill(T.grass);
  const mine = spawnUnit(world, { kind: "wombat", owner: 0, x: 300, y: 300 });
  const mine2 = spawnUnit(world, { kind: "wombat", owner: 0, x: 600, y: 300 });
  const theirs = spawnUnit(world, { kind: "ibis", owner: 1, x: 900, y: 900 });
  const tree = spawnNode(world, { kind: "gum", x: 1200, y: 1200 });
  return { world, mine, mine2, theirs, tree };
}

const tap = (picked, kind = "context", x = 1000, y = 1000) => ({
  picked,
  x,
  y,
  kind,
});

test("tapping your unit selects it", () => {
  const { world, mine } = setup();
  const { selection, command } = resolveTap(
    world,
    0,
    emptySelection(),
    tap(mine.id),
  );
  assert.deepEqual(selection, { units: [mine.id], inspect: null });
  assert.equal(command, undefined);
});

test("with nothing selected, tapping anything else inspects it", () => {
  const { world, theirs, tree } = setup();
  assert.equal(
    resolveTap(world, 0, emptySelection(), tap(theirs.id)).selection.inspect,
    theirs.id,
  );
  assert.equal(
    resolveTap(world, 0, emptySelection(), tap(tree.id)).selection.inspect,
    tree.id,
  );
  assert.deepEqual(
    resolveTap(world, 0, emptySelection(), tap(null)).selection,
    emptySelection(),
  );
});

test("with units selected, tapping the ground or a tree issues a move", () => {
  const { world, mine, tree } = setup();
  const sel = { units: [mine.id], inspect: null };
  for (const picked of [null, tree.id]) {
    const { selection, command } = resolveTap(
      world,
      0,
      sel,
      tap(picked, "context", 1000.6, 50.2),
    );
    assert.equal(selection, sel);
    assert.deepEqual(command, {
      player: 0,
      type: "move",
      units: [mine.id],
      x: 1001,
      y: 50,
    });
  }
});

test("with units selected, tapping another of yours switches selection", () => {
  const { world, mine, mine2 } = setup();
  const { selection, command } = resolveTap(
    world,
    0,
    { units: [mine.id], inspect: null },
    tap(mine2.id),
  );
  assert.deepEqual(selection.units, [mine2.id]);
  assert.equal(command, undefined);
});

test("mouse: left-click never commands, right-click always does", () => {
  const { world, mine, mine2 } = setup();
  const sel = { units: [mine.id], inspect: null };
  assert.equal(
    resolveTap(world, 0, sel, tap(null, "select")).command,
    undefined,
  );
  assert.deepEqual(
    resolveTap(world, 0, sel, tap(null, "select")).selection,
    emptySelection(),
  );
  assert.equal(
    resolveTap(world, 0, sel, tap(mine2.id, "command")).command.type,
    "move",
  );
  assert.deepEqual(
    resolveTap(world, 0, emptySelection(), tap(null, "command")).selection,
    emptySelection(),
  );
});

test("box selection keeps only your own units", () => {
  const { world, mine, mine2, theirs, tree } = setup();
  assert.deepEqual(
    resolveBox(world, 0, [tree.id, mine2.id, theirs.id, mine.id]).units,
    [mine.id, mine2.id],
  );
  assert.deepEqual(resolveBox(world, 0, [tree.id]).units, []);
});

test("select all and pruning dead units", () => {
  const { world, mine, mine2 } = setup();
  assert.deepEqual(selectAll(world, 0).units, [mine.id, mine2.id]);
  world.entities = world.entities.filter((e) => e.id !== mine.id);
  assert.deepEqual(
    pruneSelection(world, { units: [mine.id, mine2.id], inspect: mine.id }),
    {
      units: [mine2.id],
      inspect: null,
    },
  );
});
