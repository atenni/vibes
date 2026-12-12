// Pathfinding: A* search on the tile grid.
//
// Design note: A* is the workhorse of game pathfinding. It explores outwards
// from the start like a flood fill, but always expands the most *promising*
// tile first: the one with the lowest
//
//   f = g (cost so far) + h (estimated cost to the goal).
//
// If h never overestimates (it's "admissible"), the first path found to the
// goal is the shortest. We use the "octile" distance as h, which is exact on
// an empty 8-way grid, so A* goes almost straight to the goal on open ground
// and only spreads out when it meets obstacles.
//
// Details that matter in practice:
//
// - **Integer costs**: 10 for a straight step, 14 for a diagonal (≈ 10√2).
//   No floats, so every machine finds the identical path.
// - **Deterministic ties**: when two tiles have equal f, the heap breaks the
//   tie on tile index. Without this, two machines could pick different (but
//   equally short) paths and desync.
// - **No corner cutting**: a diagonal step is only allowed if both adjacent
//   straight tiles are open, so units don't clip through the corners of trees.
// - **Unreachable goals**: if the goal can't be reached, return a path to the
//   explored tile closest to it. A unit told to walk into a walled-off area
//   walks up to the wall instead of standing still.
// - **Waypoint compression**: only tiles where the direction changes are
//   kept, so a long straight walk is one waypoint, not twenty.
//
// Later improvements (if playtesting asks for them): path smoothing with
// line-of-sight checks, and flow fields for moving large groups.

import { isOpen } from "./grid.mjs";

const STRAIGHT = 10;
const DIAGONAL = 14;
const NEIGHBOURS = [
  [1, 0, STRAIGHT],
  [-1, 0, STRAIGHT],
  [0, 1, STRAIGHT],
  [0, -1, STRAIGHT],
  [1, 1, DIAGONAL],
  [-1, 1, DIAGONAL],
  [1, -1, DIAGONAL],
  [-1, -1, DIAGONAL],
];

/** Octile distance: exact cost between tiles on an open 8-way grid. */
export function octile(ax, ay, bx, by) {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return STRAIGHT * Math.max(dx, dy) + (DIAGONAL - STRAIGHT) * Math.min(dx, dy);
}

/**
 * Finds a path between tiles.
 *
 * @param {import("./grid.mjs").Grid} grid
 * @returns {{ tx: number, ty: number }[]} Waypoint tiles after the start,
 *   ending at the goal (or the reachable tile nearest it). Empty if already
 *   there.
 */
export function findPath(grid, sx, sy, gx, gy) {
  const { width, height } = grid;
  const size = width * height;
  const start = sy * width + sx;
  const goal = gy * width + gx;
  if (start === goal) return [];

  const g = new Int32Array(size).fill(-1);
  const parent = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const heap = createHeap();

  g[start] = 0;
  heap.push(octile(sx, sy, gx, gy), start);
  let best = start;
  let bestH = octile(sx, sy, gx, gy);

  while (heap.size() > 0) {
    const current = heap.pop();
    if (closed[current]) continue;
    closed[current] = 1;
    if (current === goal) {
      best = goal;
      break;
    }
    const cx = current % width;
    const cy = (current - cx) / width;
    const h = octile(cx, cy, gx, gy);
    if (h < bestH) {
      bestH = h;
      best = current;
    }
    for (const [dx, dy, cost] of NEIGHBOURS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isOpen(grid, nx, ny)) continue;
      if (
        dx !== 0 &&
        dy !== 0 &&
        (!isOpen(grid, cx + dx, cy) || !isOpen(grid, cx, cy + dy))
      )
        continue;
      const next = ny * width + nx;
      if (closed[next]) continue;
      const tentative = g[current] + cost;
      if (g[next] === -1 || tentative < g[next]) {
        g[next] = tentative;
        parent[next] = current;
        heap.push(tentative + octile(nx, ny, gx, gy), next);
      }
    }
  }

  // Walk back from the best tile, keeping only turning points.
  const tiles = [];
  for (let i = best; i !== start; i = parent[i]) tiles.push(i);
  tiles.reverse();
  const path = [];
  let prev = start;
  for (let k = 0; k < tiles.length; k++) {
    const i = tiles[k];
    const next = tiles[k + 1];
    const dir = i - prev;
    if (next === undefined || next - i !== dir)
      path.push({ tx: i % width, ty: Math.floor(i / width) });
    prev = i;
  }
  return path;
}

/**
 * A binary min-heap of (priority, index) pairs. Equal priorities pop in
 * index order, which makes the search fully deterministic.
 */
function createHeap() {
  /** @type {number[]} */
  const pri = [];
  /** @type {number[]} */
  const val = [];
  const less = (a, b) =>
    pri[a] < pri[b] || (pri[a] === pri[b] && val[a] < val[b]);
  const swap = (a, b) => {
    [pri[a], pri[b]] = [pri[b], pri[a]];
    [val[a], val[b]] = [val[b], val[a]];
  };
  return {
    size: () => pri.length,
    push(p, v) {
      pri.push(p);
      val.push(v);
      let i = pri.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (!less(i, parent)) break;
        swap(i, parent);
        i = parent;
      }
    },
    pop() {
      const top = val[0];
      const lastP = pri.pop();
      const lastV = val.pop();
      if (pri.length > 0) {
        pri[0] = /** @type {number} */ (lastP);
        val[0] = /** @type {number} */ (lastV);
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < pri.length && less(l, m)) m = l;
          if (r < pri.length && less(r, m)) m = r;
          if (m === i) break;
          swap(i, m);
          i = m;
        }
      }
      return top;
    },
  };
}
