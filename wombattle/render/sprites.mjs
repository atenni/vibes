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

import { BUILDINGS } from "../data/buildings.mjs";
import { TILE_H, TILE_W } from "./iso.mjs";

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

// --- buildings -------------------------------------------------------------
//
// Buildings are drawn from the centre of their footprint. An s × s
// footprint is a diamond 32·s wide and 16·s tall (see iso.mjs), so its
// corners sit at (0, -8s), (32s, 0), (0, 8s) and (-32s, 0) around the centre.

/** The footprint diamond's corners, inset slightly so neighbours don't touch. */
function corners(size, inset = 0.08) {
  const hw = (TILE_W / 2) * size * (1 - inset);
  const hh = (TILE_H / 2) * size * (1 - inset);
  return {
    top: [0, -hh],
    right: [hw, 0],
    bottom: [0, hh],
    left: [-hw, 0],
    hw,
    hh,
  };
}

function poly(ctx, points, fill, stroke) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

const up = ([x, y], h) => [x, y - h];

/** A box on the footprint: two visible walls and a flat top. */
function isoBox(ctx, size, h, { top, left, right }, inset) {
  const c = corners(size, inset);
  poly(ctx, [c.left, c.bottom, up(c.bottom, h), up(c.left, h)], left);
  poly(ctx, [c.bottom, c.right, up(c.right, h), up(c.bottom, h)], right);
  poly(
    ctx,
    [up(c.top, h), up(c.right, h), up(c.bottom, h), up(c.left, h)],
    top,
  );
  return c;
}

/** A pole with a team-coloured pennant. */
function flag(ctx, x, y, h, team) {
  ctx.fillStyle = "#3a2a1a";
  ctx.fillRect(x - 0.8, y - h, 1.6, h);
  ctx.fillStyle = team;
  ctx.beginPath();
  ctx.moveTo(x + 0.8, y - h);
  ctx.lineTo(x + 10, y - h + 3);
  ctx.lineTo(x + 0.8, y - h + 6);
  ctx.fill();
}

/** Construction: a dashed outline, a few stakes and a rising frame. */
function foundation(ctx, e, size, fullHeight) {
  const def = BUILDINGS[e.kind];
  const done = e.progress / def.buildTicks;
  const c = corners(size);
  poly(ctx, [c.top, c.right, c.bottom, c.left], "rgba(120, 90, 50, 0.35)");
  ctx.save();
  ctx.setLineDash([4, 3]);
  poly(
    ctx,
    [c.top, c.right, c.bottom, c.left],
    "rgba(0,0,0,0)",
    "rgba(255, 240, 200, 0.8)",
  );
  ctx.restore();
  const h = Math.max(2, fullHeight * done);
  ctx.fillStyle = "#9a7a52";
  for (const p of [c.left, c.bottom, c.right, c.top])
    ctx.fillRect(p[0] - 1, p[1] - h, 2, h);
  ctx.strokeStyle = "#9a7a52";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const [a, b] of [
    [c.left, c.bottom],
    [c.bottom, c.right],
    [c.right, c.top],
    [c.top, c.left],
  ]) {
    ctx.moveTo(a[0], a[1] - h);
    ctx.lineTo(b[0], b[1] - h);
  }
  ctx.stroke();
  return { w: c.hw * 2, h: c.hh + h + 4 };
}

/**
 * An earth mound filling a footprint: an elliptical base with a dome rising
 * `h` iso pixels above it, lit from the upper left.
 */
function mound(ctx, size, h) {
  const c = corners(size, 0.14);
  const rx = c.hw;
  const ry = c.hh;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.bezierCurveTo(-rx, -h * 1.33, rx, -h * 1.33, rx, 0);
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = "#7d6142";
  ctx.fill();
  // Sunlit upper-left flank.
  ctx.beginPath();
  ctx.moveTo(-rx * 0.85, -2);
  ctx.bezierCurveTo(
    -rx * 0.85,
    -h * 1.15,
    rx * 0.35,
    -h * 1.25,
    rx * 0.4,
    -h * 0.75,
  );
  ctx.bezierCurveTo(0, -h * 0.55, -rx * 0.5, -h * 0.2, -rx * 0.85, -2);
  ctx.fillStyle = "#9b7b55";
  ctx.fill();
  return { rx, ry };
}

/** A dark burrow entrance on the front of a mound. */
function entrance(ctx, x, y, r) {
  ctx.fillStyle = "#2b2018";
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.8, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

function den(ctx, e, team) {
  if (!e.done) return foundation(ctx, e, 3, 26);
  // A big earth mound with a corrugated-tin awning over the entrance: a
  // wombat warren that has moved into the junkyard.
  const { rx, ry } = mound(ctx, 3, 34);
  entrance(ctx, rx * 0.3, ry * 0.55, 9);
  poly(
    ctx,
    [
      [rx * 0.05, ry * 0.2 - 12],
      [rx * 0.6, ry * 0.45 - 16],
      [rx * 0.62, ry * 0.6 - 12],
      [rx * 0.07, ry * 0.35 - 8],
    ],
    "#b8bcc2",
    "rgba(0,0,0,0.3)",
  );
  // A couple of tins and a hubcap scavenged into the walls.
  ellipse(ctx, -rx * 0.45, -8, 4, 2.5, "#c0c4c8");
  ctx.fillStyle = "#a0583a";
  ctx.fillRect(-rx * 0.15, -26, 6, 4);
  flag(ctx, -rx * 0.2, -40, 22, team);
  return { w: rx * 2, h: 66 };
}

function burrow(ctx, e, team) {
  if (!e.done) return foundation(ctx, e, 2, 14);
  const { rx, ry } = mound(ctx, 2, 18);
  entrance(ctx, rx * 0.25, ry * 0.5, 6);
  flag(ctx, -rx * 0.3, -18, 14, team);
  return { w: rx * 2, h: 34 };
}

function stockpile(ctx, e, team) {
  if (!e.done) return foundation(ctx, e, 2, 10);
  // A pallet with a woodpile, a stack of tins and a bucket.
  const c = isoBox(ctx, 2, 3, {
    top: "#b08a5a",
    left: "#8a6a44",
    right: "#7a5c3a",
  });
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? "#6b4a2e" : "#7d5a38";
    ctx.fillRect(-20 + i * 2, -8 - i * 3, 16, 3);
  }
  isoBox(ctx, 0.5, 8, { top: "#d0d4d8", left: "#9aa0a6", right: "#80868c" }, 0);
  ctx.save();
  ctx.translate(14, -2);
  isoBox(
    ctx,
    0.35,
    6,
    { top: "#3e7fe0", left: "#2f6ab8", right: "#285c9e" },
    0,
  );
  ctx.restore();
  flag(ctx, c.top[0], c.top[1] - 2, 18, team);
  return { w: c.hw * 2, h: 26 };
}

function garden(ctx, e, team) {
  if (!e.done) return foundation(ctx, e, 2, 4);
  // Tilled rows; the sprouts thin out as the garden is harvested.
  const c = corners(2);
  poly(ctx, [c.top, c.right, c.bottom, c.left], "#6b4a30", "rgba(0,0,0,0.2)");
  const left = e.amount / BUILDINGS.garden.yields.amount;
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      if (variety(e.id, row * 7 + col) > left) continue;
      const x = (col - row) * (c.hw / 6);
      const y = (col + row) * (c.hh / 6);
      ellipse(ctx, x, y - 2, 3, 2.2, "#7fa84a");
      ellipse(ctx, x + 1, y - 3, 1.6, 1.2, "#a3c862");
    }
  }
  ctx.fillStyle = team;
  ctx.fillRect(c.left[0] + 4, c.left[1] - 8, 1.5, 8);
  ctx.fillRect(c.left[0] + 2, c.left[1] - 9, 5, 3);
  return { w: c.hw * 2, h: c.hh * 2 };
}

/** A tiny bundle on a worker's back showing what they're carrying. */
const CARRY_COLOURS = {
  sticks: "#7d5a38",
  grubs: "#f2e6c4",
  tin: "#c0c4c8",
  shinies: "#e8c14a",
  water: "#5aa8d0",
};
function drawCarry(ctx, e) {
  if (!e.carried) return;
  const colour = CARRY_COLOURS[e.carry] ?? "#fff";
  const r = 2 + (e.carried / 10) * 2;
  ellipse(ctx, -3, -13, r + 0.6, r * 0.8 + 0.6, "rgba(0,0,0,0.35)");
  ellipse(ctx, -3, -13, r, r * 0.8, colour);
}

// A peeled-gold crescent on a pink neon plinth. The bulbs read even when
// zoomed out, unlike a tiny sign with lettering.
function banana(ctx, e) {
  if (!e.done) return foundation(ctx, e, 3, 56);
  isoBox(ctx, 3, 12, { top: "#522e63", left: "#381e4a", right: "#231939" });
  for (let i = -6; i <= 6; i++)
    ellipse(
      ctx,
      i * 12,
      34 - Math.abs(i) * 6,
      2,
      2,
      i % 2 ? "#86fff5" : "#ff87b9",
    );
  ellipse(ctx, 0, -9, 44, 15, "#241737");
  ctx.save();
  ctx.shadowColor = "#ff67bc";
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#672b31";
  ctx.fillStyle = "#ffc128";
  ctx.beginPath();
  ctx.moveTo(-61, -45);
  ctx.bezierCurveTo(-10, -26, 35, -54, 41, -95);
  ctx.lineTo(54, -92);
  ctx.bezierCurveTo(67, -17, -23, 18, -61, -45);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fff68b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-47, -36);
  ctx.quadraticCurveTo(20, -20, 44, -79);
  ctx.stroke();
  poly(
    ctx,
    [
      [39, -90],
      [41, -100],
      [56, -97],
      [53, -87],
    ],
    "#94c759",
    "#522e38",
  );
  ellipse(ctx, -60, -44, 4, 4, "#522e38");
  ctx.restore();
  return { w: 160, h: 102 };
}

const DRAWERS = {
  banana,
  gum,
  grubLog,
  junk,
  caps,
  wombat,
  ibis,
  den,
  burrow,
  stockpile,
  garden,
};

/** Ground-shadow radius per kind, in iso pixels. Buildings cast none (their
 * walls sit on the ground). */
const SHADOW = {
  gum: 10,
  grubLog: 13,
  junk: 13,
  caps: 11,
  wombat: 9,
  ibis: 7,
  den: 0,
  burrow: 0,
  stockpile: 0,
  garden: 0,
  banana: 0,
};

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
  const size = drawer(ctx, entity, TEAM_COLOURS[entity.owner] ?? "#999");
  if (entity.type === "unit") drawCarry(ctx, entity);
  return size;
}

export function shadowRadius(kind) {
  return SHADOW[kind] ?? 8;
}

/** Selection ring radius: buildings get one round their footprint. */
export function selectionRadius(entity) {
  if (entity.type === "building")
    return (TILE_W / 2) * BUILDINGS[entity.kind].size * 0.75;
  return (SHADOW[entity.kind] ?? 8) + 4;
}
