// Test coaching against live match state, including detours. In particular
// no prompt should depend on which UI control originally gave an order.
import assert from "node:assert/strict";
import test from "node:test";
import { AGES, PARTY } from "../data/tuning.mjs";
import { startMatch } from "../sim/match.mjs";
import { step } from "../sim/tick.mjs";
import { spawnBuilding } from "../sim/world.mjs";
import { emptySelection, selectAll, findSource } from "./controller.mjs";
import { lesson } from "./tutorial.mjs";

function setup() {
  const w = startMatch({
    seed: 42,
    map: { width: 48, height: 48 },
    players: [{ faction: "wombats" }, { faction: "binChickens" }],
  });
  const p = w.players[0];
  const den = w.entities.find((e) => e.owner === 0 && e.kind === "den");
  const all = selectAll(w, 0);
  const home = { ...emptySelection(), building: den.id };
  const ask = (selection = all, ui = {}) =>
    lesson(w, 0, selection, { touch: false, ...ui });
  function run(command) {
    assert.deepEqual(step(w, [{ ...command, player: 0, tick: w.tick }]), []);
  }
  function gather(resource) {
    const target = findSource(w, 0, resource, den);
    run({ type: "gather", units: all.units, target: target.id });
  }
  return { w, p, den, all, home, ask, run, gather };
}

test("selection, finding food, queueing and cancelling respond to actual orders", () => {
  const { w, den, all, home, ask, run, gather } = setup();
  const before = structuredClone(w);
  assert.equal(ask(emptySelection()).highlight, "#select-all");
  assert.equal(ask().highlight, '[data-find="grubs"]');
  assert.match(ask(all, { touch: true, found: "grubs" }).text, /Tap .*circle/);
  assert.deepEqual(w, before);
  gather("grubs");
  assert.equal(ask().highlight, "#home");
  assert.equal(ask(home).highlight, '[data-action="train"]');
  run({ type: "train", kind: "wombat", building: den.id });
  assert.match(ask().text, /grub count/);
  run({ type: "cancel", building: den.id, index: 0 });
  assert.equal(ask(home).highlight, '[data-action="train"]');
});

test("touch placement only highlights confirmation for a valid preview", () => {
  const { all, ask } = setup();
  const placing = { kind: "burrow", shown: true, ok: false };
  assert.equal(ask(all, { placing, touch: true }).highlight, null);
  placing.ok = true;
  assert.equal(
    ask(all, { placing, touch: true }).highlight,
    '[data-action="confirm"]',
  );
  assert.equal(ask(all, { placing, touch: false }).highlight, null);
});

test("an existing base skips completed tasks; keep everyone gathering until sticks are banked", () => {
  const { w, p, den, ask, run, gather } = setup();
  spawnBuilding(w, { owner: 0, kind: "burrow", tx: 6, ty: 38, done: true });
  p.stats.gathered.grubs = 10;
  run({ type: "train", kind: "wombat", building: den.id });
  assert.equal(ask().highlight, '[data-find="sticks"]');
  gather("sticks");
  assert.equal(ask().highlight, null);
  assert.match(ask().text, /drop-off/);
  p.resources.sticks = AGES[1].cost.sticks;
  assert.equal(ask().highlight, '[data-find="tin"]');
  Object.assign(p.resources, AGES[1].cost);
  assert.equal(ask().highlight, "#race");
  run({ type: "advance", age: 1 });
  assert.match(ask().title, /Basics complete/);
});

test("a spare worker can gather tin without interrupting the stick crew", () => {
  const { w, p, den, all, ask, run, gather } = setup();
  spawnBuilding(w, { owner: 0, kind: "burrow", tx: 6, ty: 38, done: true });
  p.stats.gathered.grubs = 10;
  run({ type: "train", kind: "wombat", building: den.id });
  gather("sticks");
  for (let i = 0; i < 120; i++) step(w);
  const idle = selectAll(w, 0).units.find((id) => !all.units.includes(id));
  assert.equal(ask().highlight, "#idle");
  assert.equal(ask({ ...all, units: [idle] }).highlight, '[data-find="tin"]');
});

test("late joiners get the landmark, construction and opening party prompts", () => {
  const { w, p, ask } = setup();
  p.age = 2;
  assert.match(ask().title, /opening night/);
  for (const key in p.resources) p.resources[key] = 5000;
  assert.equal(ask().highlight, "#race");
  p.landmark = spawnBuilding(w, { owner: 0, kind: "banana", tx: 6, ty: 33 }).id;
  assert.match(ask().text, /resume building/);
  p.party = { start: 0, baseline: { ...p.stats.gathered } };
  assert.equal(ask().highlight, '[data-find="grubs"]');
  Object.assign(p.stats.gathered, PARTY);
  assert.match(ask().text, /countdown/);
});
