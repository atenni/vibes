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
  selectSameKind,
  tapIntent,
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

const tap = (picked, button = "primary", extra = {}) => ({
  picked,
  x: 1000,
  y: 1000,
  button,
  ...extra,
});
const selected = (...units) => ({
  units: units.map((u) => u.id),
  inspect: null,
});

test("clicking your unit selects it, whatever was selected", () => {
  const { world, mine, mine2 } = setup();
  for (const sel of [emptySelection(), selected(mine2)]) {
    const { selection, command } = resolveTap(world, 0, sel, tap(mine.id));
    assert.deepEqual(selection, selected(mine));
    assert.equal(command, undefined);
  }
});

test("with nothing selected, clicking anything else inspects it", () => {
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

test("with units selected, clicking the ground, a tree or an enemy moves", () => {
  const { world, mine, theirs, tree } = setup();
  const sel = selected(mine);
  for (const picked of [null, tree.id, theirs.id]) {
    const { selection, command } = resolveTap(world, 0, sel, {
      ...tap(picked),
      x: 1000.6,
      y: 50.2,
    });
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

test("right-click always commands with a selection, and does nothing without one", () => {
  const { world, mine, mine2 } = setup();
  assert.equal(
    resolveTap(world, 0, selected(mine), tap(mine2.id, "secondary")).command
      .type,
    "move",
  );
  const none = resolveTap(
    world,
    0,
    emptySelection(),
    tap(mine.id, "secondary"),
  );
  assert.deepEqual(none, { selection: emptySelection() });
});

test("shift/⌘-click toggles units in and out of the selection", () => {
  const { world, mine, mine2 } = setup();
  const added = resolveTap(
    world,
    0,
    selected(mine2),
    tap(mine.id, "primary", { add: true }),
  );
  assert.deepEqual(added.selection, selected(mine, mine2));
  const removed = resolveTap(
    world,
    0,
    added.selection,
    tap(mine2.id, "primary", { add: true }),
  );
  assert.deepEqual(removed.selection, selected(mine));
});

test("the hover intent matches what a click does", () => {
  const { world, mine, tree } = setup();
  assert.equal(
    tapIntent(world, 0, emptySelection(), mine.id, "primary"),
    "select",
  );
  assert.equal(
    tapIntent(world, 0, emptySelection(), tree.id, "primary"),
    "inspect",
  );
  assert.equal(tapIntent(world, 0, selected(mine), null, "primary"), "move");
  assert.equal(
    tapIntent(world, 0, emptySelection(), null, "secondary"),
    "none",
  );
});

test("box selection keeps only your own units, and can add", () => {
  const { world, mine, mine2, theirs, tree } = setup();
  assert.deepEqual(
    resolveBox(world, 0, [tree.id, mine2.id, theirs.id, mine.id]).units,
    [mine.id, mine2.id],
  );
  assert.deepEqual(resolveBox(world, 0, [tree.id]).units, []);
  assert.deepEqual(
    resolveBox(world, 0, [mine2.id], selected(mine), true).units,
    [mine.id, mine2.id],
  );
});

test("double-click selects all your visible units of that kind", () => {
  const { world, mine, mine2, theirs, tree } = setup();
  assert.deepEqual(
    selectSameKind(world, 0, mine.id, [mine2.id, theirs.id, tree.id]),
    selected(mine, mine2),
  );
  assert.equal(selectSameKind(world, 0, theirs.id, [theirs.id]), null);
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
