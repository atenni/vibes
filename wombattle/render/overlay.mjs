// The debug overlay: the game showing its own workings.
//
// Toggle with the "Debug" button or the backtick key. It draws:
//
// - the tile grid, with blocked tiles shaded (what the pathfinder sees);
// - each unit's remaining path, whatever its order (what A* decided);
// - each unit's separation radius (why units push apart).
//
// Designers lean on overlays like this constantly. Most "the unit is stupid"
// bugs are obvious once you can see what the unit thinks. It reads the
// world and never changes it, like the rest of the renderer.

import { TILE } from "../data/tuning.mjs";
import { buildGrid } from "../sim/grid.mjs";
import { UNIT_RADIUS } from "../sim/systems/movement.mjs";
import { isUnit } from "../sim/world.mjs";
import { TILE_H, TILE_W, toIso } from "./iso.mjs";

/**
 * @param {CanvasRenderingContext2D} ctx  Already in iso-pixel space.
 * @param {import("../sim/world.mjs").World} world
 * @param {{ alpha: number, prev: Map<number, { x: number, y: number }> }} view
 * @param {number} zoom
 */
export function drawDebug(ctx, world, view, zoom) {
  const grid = buildGrid(world);
  ctx.lineWidth = 1 / zoom;
  for (let ty = 0; ty < grid.height; ty++) {
    for (let tx = 0; tx < grid.width; tx++) {
      const top = toIso(tx * TILE, ty * TILE);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + TILE_W / 2, top.y + TILE_H / 2);
      ctx.lineTo(top.x, top.y + TILE_H);
      ctx.lineTo(top.x - TILE_W / 2, top.y + TILE_H / 2);
      ctx.closePath();
      if (grid.blocked[ty * grid.width + tx]) {
        ctx.fillStyle = "rgba(255, 60, 60, 0.22)";
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
      ctx.stroke();
    }
  }

  for (const e of world.entities) {
    if (!isUnit(e)) continue;
    const before = view.prev.get(e.id);
    const x = before ? before.x + (e.x - before.x) * view.alpha : e.x;
    const y = before ? before.y + (e.y - before.y) * view.alpha : e.y;
    const feet = toIso(x, y);

    const r = (UNIT_RADIUS / TILE) * (TILE_W / 2);
    ctx.beginPath();
    ctx.ellipse(feet.x, feet.y, r, r / 2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 0, 0.6)";
    ctx.stroke();

    if (e.order && e.order.path.length > 0) {
      ctx.beginPath();
      ctx.moveTo(feet.x, feet.y);
      for (const [wx, wy] of e.order.path) {
        const p = toIso(wx, wy);
        ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = "rgba(120, 220, 255, 0.9)";
      ctx.lineWidth = 2 / zoom;
      ctx.stroke();
      ctx.lineWidth = 1 / zoom;
      for (const [wx, wy] of e.order.path) {
        const p = toIso(wx, wy);
        ctx.fillStyle = "rgba(120, 220, 255, 0.9)";
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
    }
  }
}
