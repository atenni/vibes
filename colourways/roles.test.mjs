import assert from "node:assert/strict";
import test from "node:test";
import { hexToOklch } from "./colour.mjs";
import { DESIGNS } from "./designs.mjs";
import { accentColour, roleColours, roleProperties } from "./roles.mjs";

test("maps any palette size onto five roles, dark to light", () => {
  for (const palette of [
    ["#ffffff", "#000000"],
    ["#d5ddbc", "#931f1d", "#8a9b68"],
    [
      "#931f1d",
      "#937b63",
      "#8a9b68",
      "#b6c197",
      "#d5ddbc",
      "#020122",
      "#f2f3ae",
      "#3a7bd5",
    ],
  ]) {
    const roles = roleColours(palette);
    assert.equal(roles.length, 5);
    for (let i = 1; i < roles.length; i++) {
      assert.ok(hexToOklch(roles[i]).L >= hexToOklch(roles[i - 1]).L - 1e-6);
    }
  }
  assert.deepEqual(roleColours(["#000000", "#ffffff"]).at(0), "#000000");
  assert.deepEqual(roleColours(["#000000", "#ffffff"]).at(-1), "#ffffff");
});

test("accent is the most colourful colour", () => {
  assert.equal(accentColour(["#808080", "#ff0000", "#d5ddbc"]), "#ff0000");
});

test("exposes properties for every role", () => {
  const props = roleProperties(["#931f1d", "#d5ddbc"]);
  for (const name of [
    "--c1",
    "--c5",
    "--on1",
    "--on5",
    "--accent",
    "--on-accent",
  ]) {
    assert.match(props[name], /^#[0-9a-f]{6}$/);
  }
});

test("designs are well-formed SVG using only known paint classes", () => {
  const known = /^(f[1-5a]|o[1-5a]|s[1-5a]|bold|display|serif)$/;
  assert.equal(new Set(DESIGNS.map((d) => d.id)).size, DESIGNS.length);
  for (const design of DESIGNS) {
    assert.match(design.svg, /^<svg [^>]*viewBox="0 0 480 300"/);
    assert.ok(design.svg.endsWith("</svg>"));
    assert.doesNotMatch(design.svg, /style=|fill="#|NaN|undefined/, design.id);
    for (const [, classes] of design.svg.matchAll(/class="([^"]*)"/g)) {
      for (const name of classes.split(" "))
        assert.match(name, known, `${design.id}: ${name}`);
    }
  }
});
