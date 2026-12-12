import assert from "node:assert/strict";
import test from "node:test";
import { isOpen, nearestOpen } from "./grid.mjs";
import { findPath, octile } from "./path.mjs";

/** Builds a grid from ASCII art: '#' is blocked. */
function gridFrom(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const blocked = new Uint8Array(width * height);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => (blocked[y * width + x] = c === "#" ? 1 : 0)),
  );
  return { width, height, blocked };
}

/** Expands waypoints into every tile stepped on, checking each step. */
function walk(grid, sx, sy, path) {
  const tiles = [];
  let x = sx;
  let y = sy;
  for (const { tx, ty } of path) {
    while (x !== tx || y !== ty) {
      const dx = Math.sign(tx - x);
      const dy = Math.sign(ty - y);
      if (dx && dy) {
        assert.ok(
          isOpen(grid, x + dx, y) && isOpen(grid, x, y + dy),
          `cut a corner at ${x},${y}`,
        );
      }
      x += dx;
      y += dy;
      assert.ok(isOpen(grid, x, y), `walked into ${x},${y}`);
      tiles.push([x, y]);
    }
  }
  return tiles;
}

test("a straight run on open ground is a single waypoint", () => {
  const grid = gridFrom(["........", "........"]);
  assert.deepEqual(findPath(grid, 0, 0, 7, 0), [{ tx: 7, ty: 0 }]);
  assert.deepEqual(findPath(grid, 3, 1, 3, 1), []);
});

test("the path goes round a wall and is as short as possible", () => {
  const grid = gridFrom([
    "..........",
    "....#.....",
    "....#.....",
    "....#.....",
    "..........",
  ]);
  const path = findPath(grid, 1, 2, 8, 2);
  const tiles = walk(grid, 1, 2, path);
  assert.deepEqual(tiles.at(-1), [8, 2]);
  // Optimal by hand: two diagonals to (3,4), two straight steps past the
  // wall's foot (no cutting its corner), two diagonals up, one straight.
  let cost = 0;
  let prev = [1, 2];
  for (const t of tiles) {
    cost += t[0] !== prev[0] && t[1] !== prev[1] ? 14 : 10;
    prev = t;
  }
  assert.equal(cost, 14 + 14 + 10 + 10 + 14 + 14 + 10);
});

test("diagonals never squeeze between two blocked corners", () => {
  const grid = gridFrom(["...", ".#.", "..#", "..."]);
  walk(grid, 0, 0, findPath(grid, 0, 0, 2, 3));
});

test("an unreachable goal gives a path to the closest reachable tile", () => {
  const grid = gridFrom([".....#...", ".....#.G.", ".....#..."]);
  const path = findPath(grid, 0, 1, 7, 1);
  assert.deepEqual(path.at(-1), { tx: 4, ty: 1 });
});

test("paths are deterministic", () => {
  const grid = gridFrom([
    "..........",
    "..##..##..",
    "..........",
    "..##..##..",
    "..........",
  ]);
  const a = findPath(grid, 0, 0, 9, 4);
  for (let i = 0; i < 5; i++) assert.deepEqual(findPath(grid, 0, 0, 9, 4), a);
});

test("octile distance and nearest open tile", () => {
  assert.equal(octile(0, 0, 3, 1), 34);
  const grid = gridFrom(["...", ".##", ".##"]);
  assert.deepEqual(nearestOpen(grid, 2, 2), { tx: 2, ty: 0 });
  assert.deepEqual(nearestOpen(grid, 0, 0), { tx: 0, ty: 0 });
});
