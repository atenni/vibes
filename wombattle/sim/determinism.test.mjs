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
 * A "monkey" that plays random but valid commands. It uses its own RNG,
 * separate from the world's, just as a real player is outside the sim.
 */
function monkeyCommands(settings, ticks, seed) {
  const world = startMatch(settings);
  const rng = createRng(seed);
  const commands = [];
  for (let tick = 0; tick < ticks; tick++) {
    const thisTick = [];
    if (randInt(rng, 10) === 0) {
      const player = randInt(rng, world.players.length);
      const mine = world.entities.filter((e) => e.owner === player);
      const units = mine.filter(() => randInt(rng, 2) === 0).map((e) => e.id);
      if (units.length > 0) {
        thisTick.push(
          randInt(rng, 5) === 0
            ? { tick, player, type: "stop", units }
            : {
                tick,
                player,
                type: "move",
                units,
                x: randInt(rng, settings.map.width * TILE),
                y: randInt(rng, settings.map.height * TILE),
              },
        );
      }
    }
    const rejected = step(world, thisTick);
    assert.deepEqual(rejected, [], "the monkey only issues valid commands");
    commands.push(...thisTick);
  }
  return { commands, hash: hashWorld(world) };
}

test("the same record always produces the same world", () => {
  const { commands, hash } = monkeyCommands(SETTINGS, TICKS, 1);
  assert.ok(commands.length > 100, "the monkey should be busy");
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
