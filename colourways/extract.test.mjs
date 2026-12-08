import assert from "node:assert/strict";
import test from "node:test";
import { hexToRgb } from "./colour.mjs";
import { extractPalette, samplePixels } from "./extract.mjs";
import { seededRandom } from "./harmony.mjs";

/** RGBA bytes with `n` pixels of each colour. */
function pixels(spec) {
  const bytes = [];
  for (const [hex, n, alpha = 255] of spec) {
    const { r, g, b } = hexToRgb(hex);
    for (let i = 0; i < n; i++) bytes.push(r, g, b, alpha);
  }
  return new Uint8ClampedArray(bytes);
}

test("finds the distinct colours in an image", () => {
  const data = pixels([
    ["#102030", 400],
    ["#e8d8c0", 300],
    ["#c03020", 200],
  ]);
  assert.deepEqual(extractPalette(data, 3, seededRandom(1)), [
    "#102030",
    "#c03020",
    "#e8d8c0",
  ]);
});

test("returns fewer colours when the image has fewer", () => {
  const data = pixels([["#336699", 100]]);
  assert.deepEqual(extractPalette(data, 5, seededRandom(1)), ["#336699"]);
});

test("ignores transparent pixels", () => {
  const data = pixels([
    ["#ff0000", 50, 0],
    ["#00aa55", 50],
  ]);
  assert.equal(samplePixels(data).length, 50);
  assert.deepEqual(extractPalette(data, 2, seededRandom(1)), ["#00aa55"]);
});

test("handles empty images", () => {
  assert.deepEqual(extractPalette(new Uint8ClampedArray(), 5), []);
});
