// The renderer: draws the world as seen through the camera.
//
// Design note: the renderer is a *view* of the simulation. It reads the
// world and never changes it, so it can run at any frame rate, skip frames
// on a slow phone, or be replaced entirely (Phase 8) without affecting the
// game. Four classic techniques live here:
//
// 1. **Culling.** Only tiles and entities inside the visible rectangle are
//    drawn. A 48 × 48 map has 2,304 tiles, but a phone shows a few hundred.
// 2. **Painter's algorithm.** Entities are sorted back-to-front by depth
//    (see iso.mjs) and drawn in that order, so nearer things overlap farther
//    ones. Shadows go in a separate pass first so they never darken a
//    neighbour's body.
// 3. **Sprite picking.** While drawing, each entity's on-screen box is
//    recorded. A tap is tested against those boxes, so you select what you
//    see, even a unit half-hidden behind a tree. Units win over scenery when
//    both are under the finger: you almost always meant the wombat.
// 4. **Interpolation.** The simulation moves units 10 times a second; the
//    screen refreshes 60-120 times. Drawing each unit part-way between its
//    previous and current tick position (`alpha`, 0..1) makes 10 Hz motion
//    look smooth. The cost is that what you see is up to one tick (100 ms)
//    behind the simulation, which nobody notices in an RTS.
//
// Drawing happens in iso pixels: the canvas transform applies the camera and
// device pixel ratio, so sprite code never thinks about either.

import { TERRAIN } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";
import { BUILDINGS } from "../data/buildings.mjs";
import { unitDef } from "../data/factions.mjs";
import { isBuilding, isUnit } from "../sim/world.mjs";
import { visibleIsoRect } from "./camera.mjs";
import { depthKey, TILE_H, TILE_W, toIso } from "./iso.mjs";
import { drawDebug } from "./overlay.mjs";
import {
  drawEntity,
  drawSelection,
  selectionRadius,
  drawShadow,
  shadowRadius,
} from "./sprites.mjs";

/** Two shades per terrain, chosen per tile by a hash, for a little texture. */
export const TERRAIN_COLOURS = {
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
 * @typedef {object} View
 * @property {number} time       Milliseconds, for animation.
 * @property {number} alpha      0..1, how far between the last two ticks.
 * @property {Map<number, { x: number, y: number }>} prev  Positions at the previous tick.
 * @property {Set<number>} selected  Own selected units or building.
 * @property {number | null} inspect  Something being looked at.
 * @property {{ tx: number, ty: number } | null} selectedTile
 * @property {{ x: number, y: number, at: number } | null} marker  Last move target (sub-tiles).
 * @property {{ x0: number, y0: number, x1: number, y1: number } | null} box  Screen pixels.
 * @property {{ kind: string, tx: number, ty: number, ok: boolean } | null} ghost
 *   Building being placed.
 * @property {{ x: number, y: number } | null} rally  Selected building's rally point.
 * @property {boolean} debug
 */

/** @param {HTMLCanvasElement} canvas */
export function createRenderer(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  /** @type {{ id: number, unit: boolean, minX: number, maxX: number, minY: number, maxY: number }[]} */
  let hitBoxes = [];
  /** Where each entity's feet were drawn last frame, in iso pixels. */
  let feet = new Map();
  let zoom = 1;

  /**
   * @param {import("../sim/world.mjs").World} world
   * @param {import("./camera.mjs").Camera} cam
   * @param {View} view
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
    if (view.marker) drawMarker(view.marker, view.time);
    if (view.ghost) drawGhostFootprint(view.ghost);
    if (view.rally) drawRally(view.rally);
    drawEntities(world, rect, view);
    if (view.ghost) drawGhostBuilding(view.ghost);
    drawBars(world, rect);
    if (view.debug) drawDebug(ctx, world, view, cam.zoom);

    if (view.box) {
      // The selection box is drawn in screen space, on top of everything.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { x0, y0, x1, y1 } = view.box;
      const x = Math.min(x0, x1);
      const y = Math.min(y0, y1);
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0));
    }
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
        diamond(top.x, top.y, shades[(tx * 7 + ty * 13) % 3 === 0 ? 1 : 0]);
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

  /** Tints the tiles a building would cover: green if it fits, red if not. */
  function drawGhostFootprint(ghost) {
    const size = BUILDINGS[ghost.kind].size;
    const fill = ghost.ok
      ? "rgba(120, 255, 120, 0.35)"
      : "rgba(255, 80, 80, 0.4)";
    for (let y = ghost.ty; y < ghost.ty + size; y++) {
      for (let x = ghost.tx; x < ghost.tx + size; x++) {
        const top = toIso(x * TILE, y * TILE);
        diamond(top.x, top.y, fill);
      }
    }
  }

  /** The building itself, see-through, on top of everything. */
  function drawGhostBuilding(ghost) {
    const size = BUILDINGS[ghost.kind].size;
    const centre = toIso(
      (ghost.tx + size / 2) * TILE,
      (ghost.ty + size / 2) * TILE,
    );
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.translate(centre.x, centre.y);
    drawEntity(ctx, {
      type: "building",
      kind: ghost.kind,
      owner: 0,
      done: true,
      id: 1,
      amount: 1e9,
      progress: 0,
    });
    ctx.restore();
  }

  /** A little flag where the selected building sends new units. */
  function drawRally(rally) {
    const p = toIso(rally.x, rally.y);
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(p.x - 0.8, p.y - 18, 1.6, 18);
    ctx.fillStyle = "#e2b34a";
    ctx.beginPath();
    ctx.moveTo(p.x + 0.8, p.y - 18);
    ctx.lineTo(p.x + 11, p.y - 14.5);
    ctx.lineTo(p.x + 0.8, p.y - 11);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(226, 179, 74, 0.9)";
    ctx.lineWidth = 1.2 / zoom;
    ctx.stroke();
  }

  /** Progress bars over foundations (construction) and busy buildings
   * (training), so the economy's state is visible at a glance. */
  function drawBars(world, rect) {
    for (const e of world.entities) {
      if (!isBuilding(e)) continue;
      let fraction = -1;
      let colour = "#e2b34a";
      if (!e.done) fraction = e.progress / BUILDINGS[e.kind].buildTicks;
      else if (e.queue.length > 0) {
        fraction = e.queue[0].progress / unitDef(e.queue[0].kind).trainTicks;
        colour = "#8fd46a";
      }
      if (fraction < 0) continue;
      const p = toIso(e.x, e.y);
      if (
        p.x < rect.minX ||
        p.x > rect.maxX ||
        p.y < rect.minY ||
        p.y > rect.maxY + 60
      )
        continue;
      const w = 28;
      const y = p.y - (TILE_H / 2) * BUILDINGS[e.kind].size - 22;
      ctx.fillStyle = "rgba(20, 14, 8, 0.8)";
      ctx.fillRect(p.x - w / 2 - 1, y - 1, w + 2, 5);
      ctx.fillStyle = colour;
      ctx.fillRect(p.x - w / 2, y, w * Math.min(1, fraction), 3);
    }
  }

  /** A shrinking ring where units were last sent: instant feedback that the
   * order was understood, even before the next tick moves anyone. */
  function drawMarker(marker, time) {
    const age = (time - marker.at) / 600;
    if (age >= 1) return;
    const p = toIso(marker.x, marker.y);
    const r = 14 * (1 - age * 0.6);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r / 2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(140, 255, 140, ${1 - age})`;
    ctx.lineWidth = 2 / zoom;
    ctx.stroke();
  }

  function drawEntities(world, rect, view) {
    const visible = [];
    feet = new Map();
    for (const e of world.entities) {
      const before = view.prev.get(e.id);
      const x = before ? before.x + (e.x - before.x) * view.alpha : e.x;
      const y = before ? before.y + (e.y - before.y) * view.alpha : e.y;
      const p = toIso(x, y);
      feet.set(e.id, p);
      if (
        p.x < rect.minX ||
        p.x > rect.maxX ||
        p.y < rect.minY ||
        p.y > rect.maxY + 60
      )
        continue;
      visible.push({ e, p, depth: depthKey(x, y) });
    }
    visible.sort((a, b) => a.depth - b.depth || a.e.id - b.e.id);

    for (const { e, p } of visible) {
      ctx.save();
      ctx.translate(p.x, p.y);
      drawShadow(ctx, shadowRadius(e.kind));
      if (view.selected.has(e.id)) drawSelection(ctx, selectionRadius(e));
      else if (e.id === view.inspect)
        drawSelection(ctx, selectionRadius(e), "rgba(255, 230, 150, 0.9)");
      ctx.restore();
    }

    hitBoxes = [];
    const minHalf = MIN_TOUCH / 2 / zoom;
    for (const { e, p } of visible) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const size = drawEntity(ctx, e);
      ctx.restore();
      // Small things get a finger-sized box; units only, so a forest doesn't
      // become one big tap target.
      const unit = isUnit(e);
      const halfW = unit ? Math.max(size.w / 2, minHalf) : size.w / 2;
      const extraH = unit ? Math.max(0, minHalf * 2 - size.h) / 2 : 0;
      hitBoxes.push({
        id: e.id,
        unit,
        minX: p.x - halfW,
        maxX: p.x + halfW,
        minY: p.y - size.h - extraH,
        maxY: p.y + 4 + extraH,
      });
    }
  }

  /**
   * The entity drawn under an iso-pixel point in the last frame, or null.
   * Units first, front-most first; then scenery.
   */
  function pick(ix, iy) {
    for (const wantUnit of [true, false]) {
      for (let i = hitBoxes.length - 1; i >= 0; i--) {
        const b = hitBoxes[i];
        if (b.unit !== wantUnit) continue;
        if (ix >= b.minX && ix <= b.maxX && iy >= b.minY && iy <= b.maxY)
          return b.id;
      }
    }
    return null;
  }

  /** Ids of entities whose feet were drawn inside an iso-pixel rectangle. */
  function pickBox(minX, minY, maxX, maxY) {
    const ids = [];
    for (const [id, p] of feet) {
      if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)
        ids.push(id);
    }
    return ids;
  }

  return { draw, pick, pickBox };
}
