import assert from "node:assert/strict";
import test from "node:test";
import { TILE } from "../data/tuning.mjs";
import {
  clampToMap,
  createCamera,
  isoToScreen,
  panBy,
  screenToIso,
  zoomAt,
} from "./camera.mjs";
import { depthKey, fromIso, TILE_H, TILE_W, tileAt, toIso } from "./iso.mjs";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

test("tile corners project to a 2:1 diamond", () => {
  assert.deepEqual(toIso(0, 0), { x: 0, y: 0 });
  assert.deepEqual(toIso(TILE, 0), { x: TILE_W / 2, y: TILE_H / 2 });
  assert.deepEqual(toIso(0, TILE), { x: -TILE_W / 2, y: TILE_H / 2 });
  assert.deepEqual(toIso(TILE, TILE), { x: 0, y: TILE_H });
  assert.deepEqual(toIso(0, 0, 1), { x: 0, y: -TILE_H });
});

test("fromIso inverts toIso", () => {
  for (const [x, y] of [
    [0, 0],
    [300, 700],
    [12345, 54],
    [TILE * 20, TILE * 3],
  ]) {
    const iso = toIso(x, y);
    const back = fromIso(iso.x, iso.y);
    close(back.x, x);
    close(back.y, y);
  }
});

test("a point inside a diamond maps to that tile", () => {
  // Centre of tile (5, 9), nudged towards each corner but still inside.
  const centre = toIso(5.5 * TILE, 9.5 * TILE);
  for (const [dx, dy] of [
    [0, 0],
    [TILE_W / 2 - 2, 0],
    [0, TILE_H / 2 - 1],
    [-TILE_W / 2 + 2, 0],
    [0, -TILE_H / 2 + 1],
  ]) {
    const w = fromIso(centre.x + dx, centre.y + dy);
    assert.deepEqual(tileAt(w.x, w.y), { tx: 5, ty: 9 });
  }
});

test("depth increases towards the viewer and never ties for distinct points", () => {
  assert.ok(depthKey(0, 0) < depthKey(1, 0));
  assert.ok(depthKey(1, 0) < depthKey(1, 1));
  assert.notEqual(depthKey(2, 1), depthKey(1, 2));
});

test("screen and iso conversions are inverse at any zoom", () => {
  const cam = createCamera(100, 50, 1.7, 800, 400);
  const s = isoToScreen(cam, 333, -21);
  const back = screenToIso(cam, s.x, s.y);
  close(back.x, 333);
  close(back.y, -21);
  assert.deepEqual(isoToScreen(cam, 100, 50), { x: 400, y: 200 });
});

test("panning moves the world with the finger", () => {
  const cam = createCamera(0, 0, 2, 800, 400);
  const before = isoToScreen(cam, 10, 10);
  panBy(cam, 30, -20);
  const after = isoToScreen(cam, 10, 10);
  close(after.x - before.x, 30);
  close(after.y - before.y, -20);
});

test("zooming keeps the anchor point under the finger, within limits", () => {
  const cam = createCamera(0, 0, 1, 800, 400);
  const anchor = screenToIso(cam, 650, 120);
  zoomAt(cam, 1.8, 650, 120);
  const s = isoToScreen(cam, anchor.x, anchor.y);
  close(s.x, 650);
  close(s.y, 120);
  zoomAt(cam, 100, 0, 0);
  assert.equal(cam.zoom, 2.5);
  zoomAt(cam, 0.001, 0, 0);
  assert.equal(cam.zoom, 0.5);
});

test("the camera can't leave the map", () => {
  const cam = createCamera(1e6, -1e6, 1, 800, 400);
  clampToMap(cam, 10, 10);
  assert.ok(cam.x <= 10 * (TILE_W / 2));
  assert.ok(cam.y >= 0);
});
