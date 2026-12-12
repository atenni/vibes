// Procedural sprites: every entity drawn with canvas paths, no image files.
//
// These are deliberately simple placeholders in the style of mock-up 2a.
// Phase 8 swaps them for sprites pre-rendered in Blender. The renderer only
// ever calls `drawEntity(ctx, entity, …)`, so that swap stays inside this
// file. Each function draws in iso pixels with (0, 0) at the entity's feet;
// the renderer translates the context there first.
//
// Each drawer also reports a hit box (relative to the feet) so taps can
// select what the player *sees*, not just the tile underneath. That's how an
// isometric game lets you pick a unit standing "behind" a tall tree.

export const TEAM_COLOURS = ["#2f6fd6", "#c8322d", "#e0a526", "#8a44c8"];

/** Deterministic per-entity variety (0..1) without touching the sim RNG. */
function variety(id, salt = 0) {
  let h = Math.imul(id ^ salt, 0x9e3779b1);
  h ^= h >>> 15;
  return ((h >>> 0) % 1000) / 1000;
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A soft ground shadow under anything standing on the map. */
export function drawShadow(ctx, rx) {
  ellipse(ctx, 2, 1, rx, rx * 0.45, "rgba(30, 25, 10, 0.28)");
}

/** The ring shown under selected entities. */
export function drawSelection(ctx, rx, colour = "#fff") {
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, rx * 0.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// --- resource nodes ----------------------------------------------------

function gum(ctx, e) {
  // Eucalypt: tall pale trunk, clumpy olive crown. Size varies per tree.
  const s = 0.85 + variety(e.id) * 0.4;
  const lean = (variety(e.id, 1) - 0.5) * 4;
  const h = 34 * s;
  ctx.fillStyle = "#e7ddd0";
  ctx.beginPath();
  ctx.moveTo(-2.2 * s, 0);
  ctx.lineTo(2.2 * s, 0);
  ctx.lineTo(1.2 * s + lean, -h);
  ctx.lineTo(-1.2 * s + lean, -h);
  ctx.fill();
  ctx.fillStyle = "#b9ad9e";
  ctx.fillRect(0.4 * s + lean / 2, -h * 0.7, 1 * s, h * 0.6);
  const crown = [
    [-7, -h + 2, 8, "#4e6a3a"],
    [7, -h, 9, "#4a6537"],
    [0, -h - 8, 10, "#5d7c46"],
    [-3, -h - 2, 7, "#6a8a52"],
  ];
  for (const [dx, dy, r, colour] of crown) {
    ellipse(ctx, dx * s + lean, dy, r * s, r * s * 0.8, colour);
  }
  // Fade the crown as the tree is chopped down.
  return { w: 22 * s, h: h + 18 * s };
}

function grubLog(ctx, e) {
  const flip = variety(e.id) > 0.5 ? -1 : 1;
  ctx.save();
  ctx.scale(flip, 1);
  ctx.fillStyle = "#6b4a2e";
  ctx.beginPath();
  ctx.moveTo(-14, -2);
  ctx.lineTo(10, -10);
  ctx.lineTo(14, -4);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, 12, -7, 3.5, 3.5, "#c9a77a");
  ellipse(ctx, 12, -7, 1.6, 1.6, "#8a6a44");
  // Grubs peeking out.
  ctx.fillStyle = "#f2e6c4";
  for (const [x, y] of [
    [-6, -3],
    [0, -6],
    [4, -4],
  ])
    ellipse(ctx, x, y, 2, 1.3, "#f2e6c4");
  ctx.restore();
  return { w: 30, h: 16 };
}

function junk(ctx, e) {
  // A heap of rusty tin with a hubcap.
  const v = variety(e.id);
  ctx.fillStyle = "#7b6a5c";
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-9, -11);
  ctx.lineTo(1, -15);
  ctx.lineTo(11, -9);
  ctx.lineTo(15, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#a0583a";
  ctx.fillRect(-8, -9, 8, 5);
  ctx.fillStyle = "#c0c4c8";
  ctx.fillRect(2 + v * 3, -11, 6, 4);
  ellipse(ctx, -2, -3, 4, 2.5, "#b8bcc2");
  ellipse(ctx, -2, -3, 1.5, 1, "#6f747a");
  return { w: 32, h: 18 };
}

function caps(ctx, e) {
  // Bottle caps and blue bits, glinting.
  ellipse(ctx, 0, -2, 12, 6, "#8b6f5a");
  const colours = ["#e8c14a", "#3e7fe0", "#e8c14a", "#d9d9d9", "#3e7fe0"];
  for (let i = 0; i < 5; i++) {
    const x = (variety(e.id, i) - 0.5) * 16;
    const y = -2 - variety(e.id, i + 9) * 6;
    ellipse(ctx, x, y, 2.6, 1.6, colours[i]);
  }
  return { w: 26, h: 14 };
}

// --- units ---------------------------------------------------------------

function wombat(ctx, e, team) {
  // A chunky, low brown loaf with a team-coloured bandana.
  ellipse(ctx, 0, -6, 9, 6.5, "#7d5f44");
  ellipse(ctx, 6, -8, 5, 4.5, "#8b6a4a");
  ellipse(ctx, 4, -12, 1.6, 1.8, "#5a422c");
  ellipse(ctx, 8, -12, 1.6, 1.8, "#5a422c");
  ellipse(ctx, 10.5, -7.5, 1.6, 1.4, "#2b2018");
  ctx.fillStyle = team;
  ctx.fillRect(2, -7, 2.5, 6);
  ctx.fillStyle = "#5a422c";
  ctx.fillRect(-7, -1.5, 3, 2);
  ctx.fillRect(3, -1.5, 3, 2);
  return { w: 22, h: 16 };
}

function ibis(ctx, e, team) {
  // White body, bald black head and a long curved beak: a bin chicken.
  ctx.strokeStyle = "#2b2420";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(-1, -8);
  ctx.moveTo(2, 0);
  ctx.lineTo(1, -8);
  ctx.stroke();
  ellipse(ctx, 0, -12, 7, 5, "#efece4");
  ellipse(ctx, -5, -12, 3, 3.5, "#3a3530");
  ctx.fillStyle = team;
  ctx.fillRect(-1, -14, 5, 2);
  ctx.beginPath();
  ctx.moveTo(5, -14);
  ctx.quadraticCurveTo(7, -22, 4, -24);
  ctx.strokeStyle = "#efece4";
  ctx.lineWidth = 2;
  ctx.stroke();
  ellipse(ctx, 4, -24, 2.2, 2, "#2b2420");
  ctx.beginPath();
  ctx.moveTo(5, -24);
  ctx.quadraticCurveTo(10, -22, 10, -16);
  ctx.strokeStyle = "#2b2420";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  return { w: 18, h: 28 };
}

const DRAWERS = { gum, grubLog, junk, caps, wombat, ibis };

/** Ground-shadow radius per kind, in iso pixels. */
const SHADOW = { gum: 10, grubLog: 13, junk: 13, caps: 11, wombat: 9, ibis: 7 };

/**
 * Draws one entity with its feet at the current origin and returns its hit
 * box size in iso pixels.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {import("../sim/world.mjs").Entity} entity
 */
export function drawEntity(ctx, entity) {
  const drawer = DRAWERS[entity.kind];
  if (!drawer) {
    ellipse(ctx, 0, -6, 6, 6, "#f0f");
    return { w: 12, h: 12 };
  }
  return drawer(ctx, entity, TEAM_COLOURS[entity.owner] ?? "#999");
}

export function shadowRadius(kind) {
  return SHADOW[kind] ?? 8;
}
