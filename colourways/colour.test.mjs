import assert from "node:assert/strict";
import test from "node:test";
import {
  contrastRatio,
  formatColour,
  hexToOklch,
  hexToRgb,
  hslToRgb,
  normaliseHex,
  oklchToHex,
  rgbToHex,
  rgbToHsl,
  textColourFor,
} from "./colour.mjs";

test("normalises hex input", () => {
  assert.equal(normaliseHex("#ABC"), "#aabbcc");
  assert.equal(normaliseHex(" 931F1D "), "#931f1d");
  assert.equal(normaliseHex("#12345"), null);
  assert.equal(normaliseHex("red"), null);
});

test("round-trips hex through RGB", () => {
  assert.deepEqual(hexToRgb("#931f1d"), { r: 147, g: 31, b: 29 });
  assert.equal(rgbToHex({ r: 147, g: 31, b: 29 }), "#931f1d");
  assert.equal(rgbToHex({ r: 300, g: -4, b: 127.6 }), "#ff0080");
});

test("round-trips HSL for a spread of colours", () => {
  for (const hex of [
    "#000000",
    "#ffffff",
    "#ff0000",
    "#3a7bd5",
    "#d5ddbc",
    "#808080",
  ]) {
    assert.equal(rgbToHex(hslToRgb(rgbToHsl(hexToRgb(hex)))), hex);
  }
});

test("formats match common tools", () => {
  // Reference values from coolors.co Quick view for 931F1D.
  assert.equal(formatColour("#931f1d", "hex"), "#931f1d");
  assert.equal(formatColour("#931f1d", "rgb"), "rgb(147 31 29)");
  assert.equal(formatColour("#931f1d", "hsl"), "hsl(1 67% 35%)");
  assert.equal(formatColour("#931f1d", "hsb"), "hsb(1, 80%, 58%)");
  assert.equal(formatColour("#931f1d", "cmyk"), "cmyk(0%, 79%, 80%, 42%)");
  assert.equal(formatColour("#000000", "cmyk"), "cmyk(0%, 0%, 0%, 100%)");
});

test("LAB and OKLCH match CSS Color 4 reference values", () => {
  assert.equal(formatColour("#ffffff", "lab"), "lab(100% 0 0)");
  assert.equal(formatColour("#ffffff", "oklch"), "oklch(100% 0 0)");
  // Pure red: oklch(62.8% 0.258 29.2), lab(54.29% 80.8 69.9) in CSS (D50).
  assert.equal(formatColour("#ff0000", "oklch"), "oklch(62.8% 0.258 29.2)");
  assert.equal(formatColour("#ff0000", "lab"), "lab(54% 81 70)");
});

test("OKLCH round-trips in-gamut colours", () => {
  for (const hex of ["#931f1d", "#8a9b68", "#3a7bd5", "#f2f3ae", "#020122"]) {
    assert.equal(oklchToHex(hexToOklch(hex)), hex);
  }
});

test("out-of-gamut OKLCH keeps hue and lightness instead of clipping", () => {
  const hex = oklchToHex({ L: 0.7, C: 0.4, h: 140 });
  const back = hexToOklch(hex);
  assert.ok(Math.abs(back.L - 0.7) < 0.01, `lightness ${back.L}`);
  assert.ok(Math.abs(back.h - 140) < 2, `hue ${back.h}`);
  assert.ok(back.C < 0.4);
});

test("picks readable text colours", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 1e-9);
  assert.equal(textColourFor("#d5ddbc"), "#111111");
  assert.equal(textColourFor("#020122"), "#ffffff");
});

test("rejects unknown formats", () => {
  assert.throws(() => formatColour("#000000", "nope"), RangeError);
});
