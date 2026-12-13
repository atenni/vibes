// The minimap: the whole battlefield at a glance.
//
// Design note: the minimap is the RTS player's peripheral vision. It answers
// "where is everything?" so the main view can focus on "what's happening
// here?". It also doubles as fast travel: tap anywhere on it to jump the
// camera there. Two conventions matter:
//
// - It's drawn in the same diamond orientation as the main view, so north is
//   the same direction in both and the eye doesn't have to translate.
// - The current view is outlined, so you always know where you're looking.
//
// The terrain layer is drawn once to an offscreen canvas and reused, so
// each frame only redraws the dots and the view outline.

import { TERRAIN } from "../data/terrain.mjs";
import { TILE } from "../data/tuning.mjs";
import { screenToIso } from "./camera.mjs";
import { mapIsoBounds, toIso } from "./iso.mjs";
import { TERRAIN_COLOURS } from "./renderer.mjs";
import { TEAM_COLOURS } from "./sprites.mjs";

const NODE_COLOURS = {
  gum: "#3f5a2e",
  grubLog: "#6b4a2e",
  junk: "#9aa0a6",
  caps: "#e8c14a",
};

/** @param {HTMLCanvasElement} canvas */
export function createMinimap(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  /** @type {HTMLCanvasElement | null} */
  let terrainLayer = null;
  let layerKey = "";
  let scale = 1;
  let bounds = mapIsoBounds(1, 1);

  function layout(world) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    bounds = mapIsoBounds(world.map.width, world.map.height);
    scale = Math.min(
      w / (bounds.maxX - bounds.minX),
      h / (bounds.maxY - bounds.minY),
    );
    if (canvas.width !== Math.round(w * dpr))
      canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr))
      canvas.height = Math.round(h * dpr);
    return dpr;
  }

  /** Iso pixels → minimap CSS pixels. */
  const toMini = (ix, iy) => ({
    x:
      (ix - bounds.minX) * scale +
      (canvas.clientWidth - (bounds.maxX - bounds.minX) * scale) / 2,
    y:
      (iy - bounds.minY) * scale +
      (canvas.clientHeight - (bounds.maxY - bounds.minY) * scale) / 2,
  });

  function buildTerrainLayer(world, dpr) {
    const layer = document.createElement("canvas");
    layer.width = canvas.width;
    layer.height = canvas.height;
    const g = /** @type {CanvasRenderingContext2D} */ (layer.getContext("2d"));
    g.scale(dpr, dpr);
    const { width, height, terrain } = world.map;
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        const corners = [
          [tx, ty],
          [tx + 1, ty],
          [tx + 1, ty + 1],
          [tx, ty + 1],
        ].map(([x, y]) => {
          const p = toIso(x * TILE, y * TILE);
          return toMini(p.x, p.y);
        });
        g.beginPath();
        corners.forEach((c, i) =>
          i ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y),
        );
        g.closePath();
        g.fillStyle = TERRAIN_COLOURS[TERRAIN[terrain[ty * width + tx]].key][0];
        g.fill();
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 0.6;
        g.stroke();
      }
    }
    return layer;
  }

  /**
   * @param {import("../sim/world.mjs").World} world
   * @param {import("./camera.mjs").Camera} cam
   */
  function draw(world, cam) {
    const dpr = layout(world);
    const key = `${canvas.width}x${canvas.height}:${world.map.width}x${world.map.height}`;
    if (!terrainLayer || key !== layerKey) {
      terrainLayer = buildTerrainLayer(world, dpr);
      layerKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(terrainLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const e of world.entities) {
      const p = toIso(e.x, e.y);
      const m = toMini(p.x, p.y);
      const owned = e.owner >= 0;
      ctx.fillStyle = owned
        ? TEAM_COLOURS[e.owner]
        : (NODE_COLOURS[e.kind] ?? "#fff");
      const size = e.type === "building" ? 5 : owned ? 3 : 1.6;
      ctx.fillRect(m.x - size / 2, m.y - size / 2, size, size);
    }

    // The camera's view, as the quadrilateral of the screen corners.
    const corners = [
      [0, 0],
      [cam.width, 0],
      [cam.width, cam.height],
      [0, cam.height],
    ].map(([sx, sy]) => {
      const iso = screenToIso(cam, sx, sy);
      return toMini(iso.x, iso.y);
    });
    ctx.beginPath();
    corners.forEach((c, i) =>
      i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y),
    );
    ctx.closePath();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /** Minimap CSS pixel → iso pixel, for tap-to-jump. */
  function toIsoPoint(mx, my) {
    const ox = (canvas.clientWidth - (bounds.maxX - bounds.minX) * scale) / 2;
    const oy = (canvas.clientHeight - (bounds.maxY - bounds.minY) * scale) / 2;
    return {
      x: (mx - ox) / scale + bounds.minX,
      y: (my - oy) / scale + bounds.minY,
    };
  }

  return { draw, toIsoPoint };
}
