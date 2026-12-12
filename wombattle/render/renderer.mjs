// The renderer: draws the world as seen through the camera.
//
// Design note: the renderer is a *view* of the simulation. It reads the
// world and never changes it, so it can run at any frame rate, skip frames
// on a slow phone, or be replaced entirely (Phase 8) without affecting the
// game. Three classic isometric techniques live here:
//
// 1. **Culling.** Only tiles and entities inside the visible rectangle are
//    drawn. A 48 × 48 map has 2,304 tiles, but a phone shows a few hundred.
// 2. **Painter's algorithm.** Entities are sorted back-to-front by depth
//    (see iso.mjs) and drawn in that order, so nearer things overlap farther
//    ones. Shadows go in a separate pass first so they never darken a
//    neighbour's body.
// 3. **Sprite picking.** While drawing, each entity's on-screen box is
//    recorded. A tap is tested against those boxes front-to-back, so you
//    select what you see, even a unit half-hidden behind a tree.
//
// Drawing happens in iso pixels: the canvas transform applies the camera and
// device pixel ratio, so sprite code never thinks about either.

import { TERRAIN } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";
import { visibleIsoRect } from "./camera.mjs";
import { depthKey, TILE_H, TILE_W, toIso } from "./iso.mjs";
import {
  drawEntity,
  drawSelection,
  drawShadow,
  shadowRadius,
} from "./sprites.mjs";

/** Two shades per terrain, chosen per tile by a hash, for a little texture. */
const TERRAIN_COLOURS = {
  grass: ["#8a9a4b", "#82934a"],
  dry: ["#b3a25a", "#aa9a52"],
  dirt: ["#b7764a", "#ad6c40"],
  sand: ["#e3cf98", "#d9c48a"],
  water: ["#2f7f9b", "#2b7792"],
  road: ["#7a6f63", "#746a5e"],
};
const BACKGROUND = "#1b1a14";

/** Minimum hit box for touch, in CSS pixels (Apple's 44 pt guideline). */
const MIN_TOUCH = 44;

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createRenderer(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  /** @type {{ id: number, minX: number, maxX: number, minY: number, maxY: number }[]} */
  let hitBoxes = [];
  let zoom = 1;

  /**
   * @param {import("../sim/world.mjs").World} world
   * @param {import("./camera.mjs").Camera} cam
   * @param {{ time: number, selectedId?: number | null, selectedTile?: { tx: number, ty: number } | null }} view
   */
  function draw(world, cam, view) {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(cam.width * dpr);
    const height = Math.round(cam.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    zoom = cam.zoom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    // Camera transform: iso pixels → device pixels.
    const scale = dpr * cam.zoom;
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      dpr * (cam.width / 2) - scale * cam.x,
      dpr * (cam.height / 2) - scale * cam.y,
    );

    const rect = visibleIsoRect(cam, TILE_W);
    drawTerrain(world, rect, view.time);
    if (view.selectedTile)
      outlineTile(view.selectedTile.tx, view.selectedTile.ty);
    drawEntities(world, rect, view.selectedId ?? null);
  }

  function drawTerrain(world, rect, time) {
    const { width, height, terrain } = world.map;
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        const top = toIso(tx * TILE, ty * TILE);
        if (
          top.x < rect.minX ||
          top.x > rect.maxX ||
          top.y < rect.minY ||
          top.y > rect.maxY
        )
          continue;
        const key = TERRAIN[terrain[ty * width + tx]].key;
        const shades = TERRAIN_COLOURS[key];
        const shade = shades[(tx * 7 + ty * 13) % 3 === 0 ? 1 : 0];
        diamond(top.x, top.y, shade);
        if (key === "water" && (tx * 3 + ty * 5) % 7 === 0) {
          // A slow glint drifting across the billabong.
          const phase = Math.sin(time / 900 + tx + ty * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 + phase * 0.15})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(top.x - 8 + phase * 3, top.y + TILE_H / 2);
          ctx.lineTo(top.x + 4 + phase * 3, top.y + TILE_H / 2);
          ctx.stroke();
        }
      }
    }
  }

  /** Fills a tile diamond whose top corner is at (x, y). Grown by half a
   * pixel so neighbouring tiles overlap and no seams show through. */
  function diamond(x, y, fill) {
    const g = 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y - g);
    ctx.lineTo(x + TILE_W / 2 + g, y + TILE_H / 2);
    ctx.lineTo(x, y + TILE_H + g);
    ctx.lineTo(x - TILE_W / 2 - g, y + TILE_H / 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function outlineTile(tx, ty) {
    const top = toIso(tx * TILE, ty * TILE);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + TILE_W / 2, top.y + TILE_H / 2);
    ctx.lineTo(top.x, top.y + TILE_H);
    ctx.lineTo(top.x - TILE_W / 2, top.y + TILE_H / 2);
    ctx.closePath();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 1.5 / zoom;
    ctx.stroke();
  }

  function drawEntities(world, rect, selectedId) {
    const visible = [];
    for (const e of world.entities) {
      const p = toIso(e.x, e.y);
      if (
        p.x < rect.minX ||
        p.x > rect.maxX ||
        p.y < rect.minY ||
        p.y > rect.maxY + 60
      )
        continue;
      visible.push({ e, p, depth: depthKey(e.x, e.y) });
    }
    visible.sort((a, b) => a.depth - b.depth || a.e.id - b.e.id);

    for (const { e, p } of visible) {
      ctx.save();
      ctx.translate(p.x, p.y);
      drawShadow(ctx, shadowRadius(e.kind));
      if (e.id === selectedId) drawSelection(ctx, shadowRadius(e.kind) + 4);
      ctx.restore();
    }

    hitBoxes = [];
    const minHalf = MIN_TOUCH / 2 / zoom;
    for (const { e, p } of visible) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const size = drawEntity(ctx, e);
      ctx.restore();
      const halfW = Math.max(size.w / 2, minHalf);
      const extraH = Math.max(0, minHalf * 2 - size.h) / 2;
      hitBoxes.push({
        id: e.id,
        minX: p.x - halfW,
        maxX: p.x + halfW,
        minY: p.y - size.h - extraH,
        maxY: p.y + 4 + extraH,
      });
    }
  }

  /**
   * The id of the front-most entity drawn under an iso-pixel point in the
   * last frame, or null.
   */
  function pick(ix, iy) {
    for (let i = hitBoxes.length - 1; i >= 0; i--) {
      const b = hitBoxes[i];
      if (ix >= b.minX && ix <= b.maxX && iy >= b.minY && iy <= b.maxY)
        return b.id;
    }
    return null;
  }

  return { draw, pick };
}

export { TERRAIN_COLOURS };
