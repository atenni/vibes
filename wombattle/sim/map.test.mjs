import assert from "node:assert/strict";
import test from "node:test";
import { T, TERRAIN } from "../data/terrain.mjs";
import { generateMap, line } from "./map.mjs";

const OPTIONS = { width: 48, height: 48, players: 2 };
const SEEDS = [1, 2, 3, 42, 2026, 99999];

test("the same seed gives the same map; different seeds differ", () => {
  const a = generateMap({ ...OPTIONS, seed: 7 });
  assert.deepEqual(generateMap({ ...OPTIONS, seed: 7 }), a);
  assert.notDeepEqual(generateMap({ ...OPTIONS, seed: 8 }).terrain, a.terrain);
});

test("terrain and nodes are point-symmetric, so both players see mirrored land", () => {
  for (const seed of SEEDS) {
    const { width, height, terrain } = generateMap({ ...OPTIONS, seed });
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const mirror = (height - 1 - y) * width + (width - 1 - x);
        assert.equal(
          terrain[y * width + x],
          terrain[mirror],
          `seed ${seed}: (${x},${y}) differs from its mirror`,
        );
      }
    }
  }
  for (const seed of SEEDS) {
    const { width, height, nodes } = generateMap({ ...OPTIONS, seed });
    const key = (n) => `${n.kind}@${n.x},${n.y}`;
    const all = new Set(nodes.map(key));
    for (const n of nodes) {
      const m = { kind: n.kind, x: width - 1 - n.x, y: height - 1 - n.y };
      assert.ok(all.has(key(m)), `seed ${seed}: ${key(n)} has no mirror`);
    }
  }
});

test("there's a billabong of water in the centre and nowhere else", () => {
  for (const seed of SEEDS) {
    const { width, height, terrain } = generateMap({ ...OPTIONS, seed });
    const cx = (width - 1) >> 1;
    const cy = (height - 1) >> 1;
    assert.equal(
      terrain[cy * width + cx],
      T.water,
      `seed ${seed}: centre is dry`,
    );
    for (let i = 0; i < terrain.length; i++) {
      if (terrain[i] !== T.water) continue;
      const x = i % width;
      const y = Math.floor(i / width);
      assert.ok(
        Math.abs(x - cx) < width / 4 && Math.abs(y - cy) < height / 4,
        `stray water at ${x},${y}`,
      );
    }
  }
});

test("every player gets an identical starting bundle", () => {
  for (const seed of SEEDS) {
    const { starts, nodes } = generateMap({ ...OPTIONS, seed });
    const near = (s) =>
      nodes
        .filter((n) => Math.abs(n.x - s.x) <= 10 && Math.abs(n.y - s.y) <= 10)
        .reduce(
          (counts, n) => ({ ...counts, [n.kind]: (counts[n.kind] ?? 0) + 1 }),
          {},
        );
    const [a, b] = starts.map(near);
    assert.deepEqual(a, b, `seed ${seed}: bundles differ`);
    for (const kind of ["gum", "grubLog", "junk", "caps"]) {
      assert.ok(a[kind] > 0, `seed ${seed}: no ${kind} near start`);
    }
  }
});

test("starts are on walkable, open ground", () => {
  for (const seed of SEEDS) {
    const { width, terrain, starts, nodes } = generateMap({ ...OPTIONS, seed });
    for (const s of starts) {
      assert.ok(TERRAIN[terrain[s.y * width + s.x]].walkable);
      assert.ok(
        !nodes.some(
          (n) => Math.abs(n.x - s.x) <= 2 && Math.abs(n.y - s.y) <= 2,
        ),
        "start is cluttered",
      );
    }
  }
});

test("each base can walk to the billabong", () => {
  // Flood fill over walkable, node-free tiles from each start; it must reach
  // a tile next to water.
  for (const seed of SEEDS) {
    const { width, height, terrain, starts, nodes } = generateMap({
      ...OPTIONS,
      seed,
    });
    const blocked = new Uint8Array(width * height);
    for (const n of nodes) blocked[n.y * width + n.x] = 1;
    for (const s of starts) {
      const seen = new Uint8Array(width * height);
      const queue = [[s.x, s.y]];
      seen[s.y * width + s.x] = 1;
      let reached = false;
      while (queue.length && !reached) {
        const [x, y] = queue.shift();
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const i = ny * width + nx;
          if (terrain[i] === T.water) reached = true;
          if (seen[i] || blocked[i] || !TERRAIN[terrain[i]].walkable) continue;
          seen[i] = 1;
          queue.push([nx, ny]);
        }
      }
      assert.ok(
        reached,
        `seed ${seed}: base at ${s.x},${s.y} can't reach water`,
      );
    }
  }
});

test("nodes never sit on water, sand or each other", () => {
  for (const seed of SEEDS) {
    const { width, terrain, nodes } = generateMap({ ...OPTIONS, seed });
    const seen = new Set();
    for (const n of nodes) {
      assert.ok(![T.water, T.sand].includes(terrain[n.y * width + n.x]));
      const key = `${n.x},${n.y}`;
      assert.ok(!seen.has(key), `two nodes at ${key}`);
      seen.add(key);
    }
  }
});

test("line visits both ends without gaps", () => {
  const points = line(0, 0, 5, 2);
  assert.deepEqual(points.at(0), [0, 0]);
  assert.deepEqual(points.at(-1), [5, 2]);
  for (let i = 1; i < points.length; i++) {
    assert.ok(Math.abs(points[i][0] - points[i - 1][0]) <= 1);
    assert.ok(Math.abs(points[i][1] - points[i - 1][1]) <= 1);
  }
});
