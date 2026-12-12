// The camera: which part of the world is on screen, and how big.
//
// Design note: in an RTS the camera *is* the player's attention. A good
// camera is invisible: panning sticks exactly to the finger, zoom stays
// centred on the pinch, and you can't lose the map off-screen. Two details
// make that work:
//
// - **Anchor-preserving zoom.** When zooming, the world point under the
//   finger (or cursor) must stay under the finger. We zoom, then shift the
//   camera so that point lands back where it was.
// - **Soft limits.** The camera centre is clamped to the map's bounding box,
//   so the map can be pushed to a screen edge but never lost entirely.
//
// The camera is a plain object and these are pure functions, so they're
// unit-tested without a browser.

import { mapIsoBounds } from "./iso.mjs";

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;

/**
 * @typedef {object} Camera
 * @property {number} x       Centre of view, iso pixels.
 * @property {number} y
 * @property {number} zoom    Screen pixels per iso pixel (CSS pixels).
 * @property {number} width   Viewport size, CSS pixels.
 * @property {number} height
 */

/** @returns {Camera} */
export function createCamera(x, y, zoom, width, height) {
  return { x, y, zoom, width, height };
}

/** Iso pixels → screen (CSS) pixels. */
export function isoToScreen(cam, ix, iy) {
  return {
    x: (ix - cam.x) * cam.zoom + cam.width / 2,
    y: (iy - cam.y) * cam.zoom + cam.height / 2,
  };
}

/** Screen (CSS) pixels → iso pixels. */
export function screenToIso(cam, sx, sy) {
  return {
    x: (sx - cam.width / 2) / cam.zoom + cam.x,
    y: (sy - cam.height / 2) / cam.zoom + cam.y,
  };
}

/** Moves the view by a screen-pixel drag, so the world follows the finger. */
export function panBy(cam, dx, dy) {
  cam.x -= dx / cam.zoom;
  cam.y -= dy / cam.zoom;
}

/** Multiplies zoom by `factor`, keeping the point at (sx, sy) fixed on screen. */
export function zoomAt(cam, factor, sx, sy) {
  const before = screenToIso(cam, sx, sy);
  cam.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom * factor));
  const after = screenToIso(cam, sx, sy);
  cam.x += before.x - after.x;
  cam.y += before.y - after.y;
}

/** Keeps the camera centre within the map's iso bounding box. */
export function clampToMap(cam, mapWidth, mapHeight) {
  const b = mapIsoBounds(mapWidth, mapHeight);
  cam.x = Math.min(b.maxX, Math.max(b.minX, cam.x));
  cam.y = Math.min(b.maxY, Math.max(b.minY, cam.y));
}

/** Visible iso-pixel rectangle, padded by `margin` iso pixels for culling. */
export function visibleIsoRect(cam, margin = 0) {
  const halfW = cam.width / 2 / cam.zoom + margin;
  const halfH = cam.height / 2 / cam.zoom + margin;
  return {
    minX: cam.x - halfW,
    maxX: cam.x + halfW,
    minY: cam.y - halfH,
    maxY: cam.y + halfH,
  };
}
