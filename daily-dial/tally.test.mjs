import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addReps,
  countFor,
  dayKey,
  defaultState,
  firstGrapheme,
  msUntilMidnight,
  normalise,
  prune,
  recentDays,
  ringSegments,
  setCount,
  shiftDay,
  streak,
  updateDial,
} from "./tally.mjs";

test("dayKey uses the local calendar day", () => {
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(dayKey(new Date(2026, 0, 6, 0, 0)), "2026-01-06");
});

test("shiftDay crosses months, years and daylight saving", () => {
  assert.equal(shiftDay("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  // Sydney's clocks change on 5 April and 4 October 2026.
  assert.equal(shiftDay("2026-04-05", 1), "2026-04-06");
  assert.equal(shiftDay("2026-10-04", -1), "2026-10-03");
});

test("msUntilMidnight counts to the next local midnight", () => {
  assert.equal(msUntilMidnight(new Date(2026, 5, 1, 23, 59, 0)), 60_000);
});

test("counts are filed per day, so a new day starts at zero", () => {
  let state = defaultState();
  state = addReps(state, "a", "2026-12-10", 40);
  assert.equal(countFor(state, "a", "2026-12-10"), 40);
  assert.equal(countFor(state, "a", "2026-12-11"), 0);
});

test("addReps never goes below zero and drops empty days", () => {
  let state = addReps(defaultState(), "a", "2026-12-11", 5);
  state = addReps(state, "a", "2026-12-11", -20);
  assert.equal(countFor(state, "a", "2026-12-11"), 0);
  assert.deepEqual(state.days, {});
});

test("setCount does not mutate its input", () => {
  const before = defaultState();
  const after = setCount(before, "b", "2026-12-11", 12);
  assert.deepEqual(before.days, {});
  assert.equal(countFor(after, "b", "2026-12-11"), 12);
});

test("updateDial validates fields", () => {
  let state = updateDial(defaultState(), "a", {
    emoji: "  🏋️‍♀️ extra",
    target: -4,
    perTurn: 7,
    name: "   ",
  });
  const dial = state.dials[0];
  assert.equal(dial.emoji, "🏋️‍♀️");
  assert.equal(dial.target, 1);
  assert.equal(dial.perTurn, 20);
  assert.equal(dial.name, "Push-ups");
  state = updateDial(state, "a", { perTurn: 10, target: 250 });
  assert.equal(state.dials[0].perTurn, 10);
  assert.equal(state.dials[0].target, 250);
});

test("firstGrapheme keeps skin tones and ZWJ sequences whole", () => {
  assert.equal(firstGrapheme("👍🏽👍"), "👍🏽");
  assert.equal(firstGrapheme("👨‍👩‍👧 family"), "👨‍👩‍👧");
  assert.equal(firstGrapheme(""), "");
  assert.equal(firstGrapheme(undefined), "");
});

test("normalise repairs junk and keeps valid data", () => {
  assert.deepEqual(normalise(null), defaultState());
  assert.deepEqual(normalise("nonsense"), defaultState());
  const state = normalise({
    dials: [{ id: "b", emoji: "🧘", target: "30", perTurn: 5 }],
    days: {
      "2026-12-11": { a: 12.4, b: -3, zz: 9 },
      "not-a-day": { a: 3 },
      "2026-12-10": "oops",
    },
  });
  assert.equal(state.dials[0].emoji, "💪");
  assert.deepEqual(state.dials[1], {
    id: "b",
    emoji: "🧘",
    name: "Squats",
    target: 30,
    perTurn: 5,
  });
  assert.deepEqual(state.days, { "2026-12-11": { a: 12 } });
});

test("recentDays returns the week ending today, oldest first", () => {
  let state = defaultState();
  state = setCount(state, "a", "2026-12-11", 50);
  state = setCount(state, "a", "2026-12-05", 120);
  const week = recentDays(state, "a", "2026-12-11");
  assert.equal(week.length, 7);
  assert.equal(week[0].day, "2026-12-05");
  assert.equal(week[0].ratio, 1);
  assert.equal(week[0].met, true);
  assert.equal(week[6].ratio, 0.5);
  assert.equal(week[6].today, true);
});

test("streak counts met days and forgives an unfinished today", () => {
  let state = defaultState();
  for (const day of ["2026-12-08", "2026-12-09", "2026-12-10"]) {
    state = setCount(state, "a", day, 100);
  }
  assert.equal(streak(state, "a", "2026-12-11"), 3);
  state = setCount(state, "a", "2026-12-11", 100);
  assert.equal(streak(state, "a", "2026-12-11"), 4);
  assert.equal(streak(state, "a", "2026-12-13"), 0);
  assert.equal(streak(state, "b", "2026-12-11"), 0);
});

test("prune drops old days", () => {
  let state = setCount(defaultState(), "a", "2025-01-01", 5);
  state = setCount(state, "a", "2026-12-01", 5);
  assert.deepEqual(Object.keys(prune(state, "2026-12-11").days), [
    "2026-12-01",
  ]);
});

test("ringSegments shows a ghost for adding and removing", () => {
  assert.deepEqual(ringSegments(50, 25, 100), {
    solid: 0.5,
    ghost: [0.5, 0.75],
    removing: false,
  });
  assert.deepEqual(ringSegments(50, -20, 100), {
    solid: 0.3,
    ghost: [0.3, 0.5],
    removing: true,
  });
  assert.equal(ringSegments(150, 0, 100).solid, 1);
});
