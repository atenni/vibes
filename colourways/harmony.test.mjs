import assert from "node:assert/strict";
import test from "node:test";
import { hexToOklch } from "./colour.mjs";
import {
  METHODS,
  distance,
  generatePalette,
  mix,
  seededRandom,
} from "./harmony.mjs";

const hueGap = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

test("same seed, same palette", () => {
  const a = generatePalette({ count: 5, random: seededRandom(42) });
  const b = generatePalette({ count: 5, random: seededRandom(42) });
  assert.deepEqual(a, b);
});

test("respects count limits", () => {
  for (const count of [1, 2, 5, 10, 12]) {
    const { colours } = generatePalette({ count, random: seededRandom(count) });
    assert.equal(colours.length, Math.min(10, Math.max(2, count)));
    for (const c of colours) assert.match(c, /^#[0-9a-f]{6}$/);
  }
});

test("locked colours stay where they are", () => {
  const locked = [null, "#931f1d", null, null, "#d5ddbc"];
  for (const method of METHODS) {
    const { colours } = generatePalette({
      count: 5,
      method: method.id,
      locked,
      random: seededRandom(7),
    });
    assert.equal(colours[1], "#931f1d");
    assert.equal(colours[4], "#d5ddbc");
  }
});

test("auto picks a concrete method", () => {
  const { method } = generatePalette({
    method: "auto",
    random: seededRandom(1),
  });
  assert.ok(METHODS.some((m) => m.id === method && m.offsets));
});

test("complementary palettes use opposite hues", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const base = "#3a7bd5";
    const { colours } = generatePalette({
      count: 4,
      method: "complementary",
      base,
      random: seededRandom(seed),
    });
    const baseHue = hexToOklch(base).h;
    const hues = colours
      .map(hexToOklch)
      .filter((c) => c.C > 0.03)
      .map((c) => c.h);
    // Every coloured swatch sits near the base hue or its complement (allowing
    // for jitter and hue shift when chroma is reduced to fit sRGB).
    for (const h of hues) {
      const near = Math.min(hueGap(h, baseHue), hueGap(h, baseHue + 180));
      assert.ok(
        near < 25,
        `seed ${seed}: hue ${h.toFixed(1)} vs base ${baseHue.toFixed(1)}`,
      );
    }
  }
});

test("monochromatic palettes share a hue and run dark to light", () => {
  const base = "#8a9b68";
  const { colours } = generatePalette({
    count: 5,
    method: "monochromatic",
    base,
    random: seededRandom(3),
  });
  const lch = colours.map(hexToOklch);
  for (const c of lch.filter((c) => c.C > 0.02)) {
    assert.ok(hueGap(c.h, hexToOklch(base).h) < 15, `hue ${c.h}`);
  }
  for (let i = 1; i < lch.length; i++) assert.ok(lch[i].L >= lch[i - 1].L);
});

test("generated colours are distinguishable", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { colours } = generatePalette({
      count: 5,
      random: seededRandom(seed),
    });
    for (let i = 0; i < colours.length; i++) {
      for (let j = i + 1; j < colours.length; j++) {
        assert.ok(
          distance(colours[i], colours[j]) > 0.03,
          `seed ${seed}: ${colours[i]} ~ ${colours[j]}`,
        );
      }
    }
  }
});

test("mixes in OKLab", () => {
  assert.equal(mix("#000000", "#000000"), "#000000");
  assert.equal(mix("#ff0000", "#0000ff", 0), "#ff0000");
  assert.equal(mix("#ff0000", "#0000ff", 1), "#0000ff");
});
