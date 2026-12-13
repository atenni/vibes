// The determinism harness: the guarantee everything else is built on.
//
// These tests generate long, random-but-seeded command streams and check that
// the simulation always reaches the same state, whichever way it's run:
// straight through, replayed from a record, or saved and loaded mid-match.
// When a new system arrives, it's automatically covered here. If a test here
// fails, look for Math.random, floats, Date.now, or iteration over something
// without a stable order.

import assert from "node:assert/strict";
import test from "node:test";
import { TILE } from "../data/tuning.mjs";
import { hashWorld } from "./hash.mjs";
import {
  commandsByTick,
  playRecord,
  startMatch,
  verifyRecord,
} from "./match.mjs";
import { createRng, randInt } from "./rng.mjs";
import { step } from "./tick.mjs";
import { SIM_VERSION } from "./world.mjs";

const SETTINGS = {
  seed: 20261212,
  map: { width: 48, height: 48 },
  players: [{ faction: "wombats" }, { faction: "binChickens" }],
};
const TICKS = 3000; // five minutes of game time

/**
 * A "monkey" that plays random commands. It uses its own RNG, separate from
 * the world's, just as a real player is outside the sim. It mostly issues
 * sensible commands (gather, build, train) so the economy actually runs,
 * plus some nonsense, which the sim must reject the same way every time.
 */
function monkeyCommands(settings, ticks, seed) {
  const world = startMatch(settings);
  const rng = createRng(seed);
  const commands = [];
  let rejectedCount = 0;
  const pickOne = (items) => items[randInt(rng, items.length)];
  for (let tick = 0; tick < ticks; tick++) {
    const thisTick = [];
    if (randInt(rng, 8) === 0) {
      const player = randInt(rng, world.players.length);
      const units = world.entities.filter(
        (e) => e.owner === player && e.type === "unit",
      );
      const buildings = world.entities.filter(
        (e) => e.owner === player && e.type === "building",
      );
      const nodes = world.entities.filter((e) => e.type === "node");
      const some = units.filter(() => randInt(rng, 2) === 0).map((e) => e.id);
      const x = randInt(rng, settings.map.width * TILE);
      const y = randInt(rng, settings.map.height * TILE);
      const roll = randInt(rng, 10);
      if (some.length > 0 && roll < 3) {
        thisTick.push({ tick, player, type: "move", units: some, x, y });
      } else if (some.length > 0 && roll < 6 && nodes.length > 0) {
        thisTick.push({
          tick,
          player,
          type: "gather",
          units: some,
          target: pickOne(nodes).id,
        });
      } else if (some.length > 0 && roll === 6) {
        const kind = pickOne(["burrow", "stockpile", "garden"]);
        const home = buildings[0] ?? { tx: 10, ty: 10 };
        const tx = home.tx + randInt(rng, 13) - 6;
        const ty = home.ty + randInt(rng, 13) - 6;
        thisTick.push({
          tick,
          player,
          type: "build",
          units: some,
          kind,
          tx,
          ty,
        });
      } else if (buildings.length > 0 && roll < 9) {
        thisTick.push({
          tick,
          player,
          type: "train",
          building: pickOne(buildings).id,
          kind: "wombat",
        });
      } else if (some.length > 0) {
        thisTick.push({ tick, player, type: "stop", units: some });
      }
    }
    rejectedCount += step(world, thisTick).length;
    commands.push(...thisTick);
  }
  return { commands, hash: hashWorld(world), world, rejectedCount };
}

test("the same record always produces the same world", () => {
  const { commands, hash, world, rejectedCount } = monkeyCommands(
    SETTINGS,
    TICKS,
    1,
  );
  assert.ok(commands.length > 100, "the monkey should be busy");
  assert.ok(
    rejectedCount > 0 && rejectedCount < commands.length,
    "a mix of valid and invalid commands",
  );
  // The economy ran: something was gathered, built and trained.
  const stats = world.players.map((p) => p.stats);
  assert.ok(
    stats.some((s) => Object.values(s.gathered).some((n) => n > 0)),
    "nothing gathered",
  );
  assert.ok(
    world.entities.some((e) => e.type === "building" && e.kind !== "den"),
    "nothing built",
  );
  const record = {
    version: SIM_VERSION,
    settings: SETTINGS,
    commands,
    ticks: TICKS,
    hash,
  };
  assert.deepEqual(verifyRecord(record), {
    ok: true,
    expected: hash,
    actual: hash,
  });
  // A record survives being saved as JSON (a replay file).
  assert.equal(verifyRecord(JSON.parse(JSON.stringify(record))).ok, true);
});

test("different seeds or commands give different worlds", () => {
  const a = monkeyCommands(SETTINGS, 500, 1);
  const b = monkeyCommands(SETTINGS, 500, 2);
  assert.notEqual(a.hash, b.hash);
});

test("saving and loading mid-match doesn't change the outcome", () => {
  const { commands, hash } = monkeyCommands(SETTINGS, TICKS, 3);
  const byTick = commandsByTick(commands);
  const world = startMatch(SETTINGS);
  while (world.tick < TICKS / 2) step(world, byTick.get(world.tick));
  // A save file is just the world as JSON.
  const loaded = JSON.parse(JSON.stringify(world));
  while (loaded.tick < TICKS) step(loaded, byTick.get(loaded.tick));
  assert.equal(hashWorld(loaded), hash);
});

test("the world contains no floats after a long match", () => {
  // hashWorld throws on any non-integer number in the state.
  const { commands } = monkeyCommands(SETTINGS, TICKS, 4);
  assert.doesNotThrow(() =>
    hashWorld(
      playRecord({
        version: SIM_VERSION,
        settings: SETTINGS,
        commands,
        ticks: TICKS,
      }),
    ),
  );
});

test("records from another sim version are refused", () => {
  assert.throws(
    () =>
      playRecord({
        version: SIM_VERSION + 1,
        settings: SETTINGS,
        commands: [],
        ticks: 1,
      }),
    /sim version/,
  );
});
