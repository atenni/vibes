import assert from "node:assert/strict";
import test from "node:test";
import { T } from "../data/terrain.mjs";
import {
  createWorld,
  spawnBuilding,
  spawnNode,
  spawnUnit,
} from "../sim/world.mjs";
import {
  emptySelection,
  findSource,
  idleWorkers,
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
    map: { width: 20, height: 20 },
    players: [{ faction: "wombats" }, { faction: "binChickens" }],
  });
  world.map.terrain.fill(T.grass);
  world.map.terrain[19 * 20 + 19] = T.water;
  const mine = spawnUnit(world, { kind: "wombat", owner: 0, x: 300, y: 300 });
  const mine2 = spawnUnit(world, { kind: "wombat", owner: 0, x: 600, y: 300 });
  const theirs = spawnUnit(world, { kind: "ibis", owner: 1, x: 900, y: 900 });
  const tree = spawnNode(world, { kind: "gum", x: 1200, y: 1200 });
  const den = spawnBuilding(world, {
    kind: "den",
    owner: 0,
    tx: 10,
    ty: 2,
    done: true,
  });
  const site = spawnBuilding(world, {
    kind: "burrow",
    owner: 0,
    tx: 14,
    ty: 2,
  });
  const garden = spawnBuilding(world, {
    kind: "garden",
    owner: 0,
    tx: 14,
    ty: 8,
    done: true,
  });
  return { world, mine, mine2, theirs, tree, den, site, garden };
}

test("resource shortcuts find the closest source, including gardens and water", () => {
  const { world, mine, tree, garden } = setup();
  spawnNode(world, { kind: "gum", x: 4000, y: 3000 });
  assert.equal(findSource(world, 0, "sticks", mine), tree);
  assert.equal(findSource(world, 0, "grubs", mine), garden);
  assert.equal(findSource(world, 1, "grubs", mine), null);
  assert.deepEqual(findSource(world, 0, "water", mine), { x: 4992, y: 4992 });
});

const tap = (picked, button = "primary", extra = {}) => ({
  picked,
  x: 1000,
  y: 1000,
  button,
  ...extra,
});
const units = (...us) => ({ ...emptySelection(), units: us.map((u) => u.id) });
const building = (b) => ({ ...emptySelection(), building: b.id });
const WATER = { x: 19 * 256 + 100, y: 19 * 256 + 100 };

test("clicking your unit selects it, whatever was selected", () => {
  const { world, mine, mine2, den } = setup();
  for (const sel of [emptySelection(), units(mine2), building(den)]) {
    const { selection, command } = resolveTap(world, 0, sel, tap(mine.id));
    assert.deepEqual(selection, units(mine));
    assert.equal(command, undefined);
  }
});

test("with nothing selected: buildings select, anything else inspects", () => {
  const { world, theirs, tree, den } = setup();
  assert.deepEqual(
    resolveTap(world, 0, emptySelection(), tap(den.id)).selection,
    building(den),
  );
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

test("workers: tap a resource to gather, water to fetch it, a site to help build", () => {
  const { world, mine, tree, site, garden } = setup();
  const sel = units(mine);
  assert.deepEqual(resolveTap(world, 0, sel, tap(tree.id)).command, {
    player: 0,
    type: "gather",
    units: [mine.id],
    target: tree.id,
  });
  assert.deepEqual(resolveTap(world, 0, sel, tap(garden.id)).command, {
    player: 0,
    type: "gather",
    units: [mine.id],
    target: garden.id,
  });
  assert.deepEqual(resolveTap(world, 0, sel, tap(site.id)).command, {
    player: 0,
    type: "repair",
    units: [mine.id],
    target: site.id,
  });
  assert.deepEqual(
    resolveTap(world, 0, sel, tap(null, "primary", WATER)).command,
    {
      player: 0,
      type: "gather",
      units: [mine.id],
      ...WATER,
    },
  );
});

test("units: tap the ground, an enemy or a finished building to move", () => {
  const { world, mine, theirs, den } = setup();
  for (const picked of [null, theirs.id, den.id]) {
    const { command } = resolveTap(world, 0, units(mine), {
      ...tap(picked),
      x: 1000.6,
      y: 50.2,
    });
    assert.deepEqual(command, {
      player: 0,
      type: "move",
      units: [mine.id],
      x: 1001,
      y: 50,
    });
  }
});

test("a selected building: tap the ground or a resource to set its rally point", () => {
  const { world, den, tree, site } = setup();
  const sel = building(den);
  assert.deepEqual(resolveTap(world, 0, sel, tap(null)).command, {
    player: 0,
    type: "rally",
    building: den.id,
    x: 1000,
    y: 1000,
  });
  assert.equal(resolveTap(world, 0, sel, tap(tree.id)).command.target, tree.id);
  // Tapping another of your buildings selects it instead.
  assert.deepEqual(
    resolveTap(world, 0, sel, tap(site.id)).selection,
    building(site),
  );
});

test("right-click always commands with a selection, and does nothing without one", () => {
  const { world, mine, mine2 } = setup();
  assert.equal(
    resolveTap(world, 0, units(mine), tap(mine2.id, "secondary")).command.type,
    "move",
  );
  const none = resolveTap(
    world,
    0,
    emptySelection(),
    tap(mine.id, "secondary"),
  );
  assert.equal(none.command, undefined);
  assert.deepEqual(none.selection, emptySelection());
});

test("shift/⌘-click toggles units in and out of the selection", () => {
  const { world, mine, mine2 } = setup();
  const added = resolveTap(
    world,
    0,
    units(mine2),
    tap(mine.id, "primary", { add: true }),
  );
  assert.deepEqual(added.selection, units(mine, mine2));
  const removed = resolveTap(
    world,
    0,
    added.selection,
    tap(mine2.id, "primary", { add: true }),
  );
  assert.deepEqual(removed.selection, units(mine));
});

test("the hover intent matches what a click does", () => {
  const { world, mine, tree, den } = setup();
  const g = { x: 1000, y: 1000 };
  assert.equal(
    tapIntent(world, 0, emptySelection(), mine.id, g, "primary"),
    "select",
  );
  assert.equal(
    tapIntent(world, 0, emptySelection(), tree.id, g, "primary"),
    "inspect",
  );
  assert.equal(
    tapIntent(world, 0, units(mine), tree.id, g, "primary"),
    "gather",
  );
  assert.equal(tapIntent(world, 0, units(mine), null, g, "primary"), "move");
  assert.equal(tapIntent(world, 0, building(den), null, g, "primary"), "rally");
  assert.equal(
    tapIntent(world, 0, emptySelection(), null, g, "secondary"),
    "none",
  );
});

test("box selection keeps only your own units, and can add", () => {
  const { world, mine, mine2, theirs, tree, den } = setup();
  assert.deepEqual(
    resolveBox(world, 0, [tree.id, mine2.id, theirs.id, den.id, mine.id]).units,
    [mine.id, mine2.id],
  );
  assert.deepEqual(resolveBox(world, 0, [tree.id]).units, []);
  assert.deepEqual(resolveBox(world, 0, [mine2.id], units(mine), true).units, [
    mine.id,
    mine2.id,
  ]);
});

test("double-click selects all your visible units of that kind", () => {
  const { world, mine, mine2, theirs, tree } = setup();
  assert.deepEqual(
    selectSameKind(world, 0, mine.id, [mine2.id, theirs.id, tree.id]),
    units(mine, mine2),
  );
  assert.equal(selectSameKind(world, 0, theirs.id, [theirs.id]), null);
});

test("select all, idle workers and pruning dead things", () => {
  const { world, mine, mine2, den } = setup();
  assert.deepEqual(selectAll(world, 0).units, [mine.id, mine2.id]);
  mine2.order = { type: "move", path: [[0, 0]] };
  assert.deepEqual(idleWorkers(world, 0), [mine.id]);
  world.entities = world.entities.filter(
    (e) => e.id !== mine.id && e.id !== den.id,
  );
  assert.deepEqual(
    pruneSelection(world, {
      units: [mine.id, mine2.id],
      building: den.id,
      inspect: mine.id,
    }),
    {
      units: [mine2.id],
      building: null,
      inspect: null,
    },
  );
});
