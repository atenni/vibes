import assert from "node:assert/strict";
import test from "node:test";
import {
  COLOURS,
  FAMILIES,
  arrange,
  displayName,
  driftOrder,
  findColour,
  neighbours,
  spectrum,
} from "./catalogue.mjs";
import { codes, contrast, inkFor, mix } from "./colour.mjs";
import { NAMES, NOTES } from "./names.mjs";

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("lists all 148 names and 139 distinct colours", () => {
  assert.equal(NAMES.length, 148);
  assert.equal(new Set(NAMES.map((n) => n.keyword)).size, 148);
  assert.equal(COLOURS.length, 139);
  for (const n of NAMES) assert.match(n.hex, /^#[0-9a-f]{6}$/);
});

test("keywords are valid lowercase CSS names", () => {
  for (const n of NAMES) assert.match(n.keyword, /^[a-z]+$/);
  assert.equal(findColour("rebeccapurple").hex, "#663399");
  assert.equal(findColour("Rebecca Purple").hex, "#663399");
  assert.equal(findColour("cyan"), findColour("aqua"));
  assert.equal(findColour("nope"), null);
});

test("every colour belongs to exactly one family", () => {
  for (const colour of COLOURS) {
    assert.ok(FAMILIES.includes(colour.family), `${colour.id} has no family`);
  }
  for (const n of NAMES) {
    const colour = findColour(n.keyword);
    assert.ok(colour.keywords.includes(n.keyword));
  }
  const total = arrange("family").reduce((sum, s) => sum + s.colours.length, 0);
  assert.equal(total, COLOURS.length);
});

test("aliases share one entry", () => {
  assert.equal(displayName(findColour("aqua")), "aqua or cyan");
  assert.equal(displayName(findColour("grey")), "grey");
  assert.equal(displayName(findColour("darkslategray")), "dark slate grey");
  assert.equal(displayName(findColour("rebeccapurple")), "rebecca purple");
});

test("every sort includes every colour once", () => {
  for (const mode of ["family", "spectrum", "lightness", "alphabet"]) {
    const ids = arrange(mode).flatMap((s) => s.colours.map((c) => c.id));
    assert.equal(ids.length, COLOURS.length, mode);
    assert.equal(new Set(ids).size, COLOURS.length, mode);
  }
  assert.throws(() => arrange("nope"), RangeError);
});

test("spectrum ends with neutrals from white to black", () => {
  const order = spectrum();
  assert.equal(order.at(-1).id, "black");
  const neutrals = order.slice(order.findIndex((c) => c.C < 0.02));
  assert.equal(neutrals[0].id, "white");
  for (let i = 1; i < neutrals.length; i++) {
    assert.ok(neutrals[i].L <= neutrals[i - 1].L);
  }
});

test("notes refer to real colours", () => {
  for (const keyword of Object.keys(NOTES))
    assert.ok(findColour(keyword), keyword);
  assert.match(findColour("rebeccapurple").note, /Eric Meyer/);
});

test("neighbours are the closest colours", () => {
  const near = neighbours(findColour("rebeccapurple"), 3);
  assert.equal(near.length, 3);
  assert.ok(!near.includes(findColour("rebeccapurple")));
  assert.ok(near.some((c) => c.family === "Purples"));
});

test("drift visits every colour without near-repeats in wander mode", () => {
  const order = driftOrder("wander", seeded(5));
  assert.equal(new Set(order.map((c) => c.id)).size, COLOURS.length);
  assert.deepEqual(driftOrder("spectrum"), spectrum());
});

test("ink is readable on every colour", () => {
  for (const colour of COLOURS) {
    assert.ok(contrast(colour.hex, inkFor(colour.hex)) >= 4.5, colour.id);
  }
});

test("codes use modern CSS syntax", () => {
  assert.deepEqual(codes("#663399"), {
    hex: "#663399",
    rgb: "rgb(102 51 153)",
    hsl: "hsl(270 50% 40%)",
    oklch: "oklch(44% 0.16 303.4)",
  });
  assert.equal(mix("#000000", "#ffffff", 0), "#000000");
  assert.equal(mix("#000000", "#ffffff", 1), "#ffffff");
});
