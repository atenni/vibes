// Wombattle's entry point: the only module that knows about every layer.
//
// It owns the game loop, which has two clocks running at different speeds:
//
// - The **simulation clock** ticks at a fixed TICKS_PER_SECOND. Real time is
//   added to an accumulator, and whole ticks are taken out of it. This is
//   the "Fix Your Timestep!" pattern, and it's what keeps the game
//   deterministic whatever the frame rate.
// - The **render clock** runs at the display's refresh rate, drawing
//   whatever the simulation looks like now.
//
// Input flows one way: gestures → camera (purely visual), or gestures →
// commands → simulation (game actions, from Phase 3 on).

import { TERRAIN } from "./data/terrain.mjs";
import { RESOURCE_NODES } from "./data/resources.mjs";
import { TICKS_PER_SECOND, TILE } from "./data/tuning.mjs";
import { unitDef } from "./data/factions.mjs";
import {
  clampToMap,
  createCamera,
  panBy,
  screenToIso,
  zoomAt,
} from "./render/camera.mjs";
import { fromIso, tileAt, toIso } from "./render/iso.mjs";
import { createMinimap } from "./render/minimap.mjs";
import { createRenderer } from "./render/renderer.mjs";
import { startMatch, startTiles } from "./sim/match.mjs";
import { step } from "./sim/tick.mjs";
import { getEntity, terrainAt } from "./sim/world.mjs";
import { createGestures } from "./ui/gestures.mjs";

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Never simulate more than this many ticks per frame, so a long pause (a
 * backgrounded tab) doesn't freeze the page while it catches up. */
const MAX_TICKS_PER_FRAME = 5;

const params = new URLSearchParams(location.search);
const seed =
  Number.parseInt(params.get("seed") ?? "", 10) ||
  Math.floor(Math.random() * 1e6);
const settings = {
  seed,
  map: { width: 48, height: 48 },
  players: [{ faction: "wombats" }, { faction: "binChickens" }],
};

const world = startMatch(settings);
const humanPlayer = 0;

const canvas = /** @type {HTMLCanvasElement} */ (
  document.getElementById("view")
);
const miniCanvas = /** @type {HTMLCanvasElement} */ (
  document.getElementById("minimap")
);
const info = /** @type {HTMLElement} */ (document.getElementById("info"));
const seedLabel = /** @type {HTMLElement} */ (document.getElementById("seed"));
seedLabel.textContent = `Map ${seed}`;
seedLabel.title = "Add ?seed=" + seed + " to the URL to replay this map";

const renderer = createRenderer(canvas);
const minimap = createMinimap(miniCanvas);

// Start the camera over the human player's base.
const home = startTiles(settings)[humanPlayer];
const homeIso = toIso((home.x + 0.5) * TILE, (home.y + 0.5) * TILE);
const cam = createCamera(
  homeIso.x,
  homeIso.y,
  1.2,
  canvas.clientWidth,
  canvas.clientHeight,
);

/** What the player has tapped: an entity id, or a tile. */
let selectedId = /** @type {number | null} */ (null);
let selectedTile = /** @type {{ tx: number, ty: number } | null} */ (null);

function describeSelection() {
  if (selectedId !== null) {
    const e = getEntity(world, selectedId);
    if (!e) return "";
    if (e.kind in RESOURCE_NODES) {
      const def = RESOURCE_NODES[e.kind];
      return `${def.name} · ${e.amount} ${def.gives}`;
    }
    const owner = e.owner === humanPlayer ? "Yours" : `Player ${e.owner + 1}`;
    return `${unitDef(e.kind).name} · ${owner} · ${e.hp} hp`;
  }
  if (selectedTile) {
    const t = terrainAt(world, selectedTile.tx, selectedTile.ty);
    if (t < 0) return "";
    const key = TERRAIN[t].key;
    const label = key === "water" ? "billabong" : key;
    return `${label[0].toUpperCase()}${label.slice(1)} · tile ${selectedTile.tx}, ${selectedTile.ty}`;
  }
  return "";
}

function updateInfo() {
  const text = describeSelection();
  info.textContent = text;
  info.hidden = text === "";
}

const gestures = createGestures({
  onTap(sx, sy) {
    const iso = screenToIso(cam, sx, sy);
    const id = renderer.pick(iso.x, iso.y);
    if (id !== null) {
      selectedId = id;
      selectedTile = null;
    } else {
      const w = fromIso(iso.x, iso.y);
      const tile = tileAt(w.x, w.y);
      const onMap = terrainAt(world, tile.tx, tile.ty) >= 0;
      selectedId = null;
      selectedTile = onMap ? tile : null;
    }
    updateInfo();
  },
  onPan(dx, dy) {
    panBy(cam, dx, dy);
    clampToMap(cam, world.map.width, world.map.height);
  },
  onZoom(factor, sx, sy) {
    zoomAt(cam, factor, sx, sy);
    clampToMap(cam, world.map.width, world.map.height);
  },
});

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  gestures.down(e.pointerId, e.offsetX, e.offsetY, e.timeStamp);
});
canvas.addEventListener("pointermove", (e) =>
  gestures.move(e.pointerId, e.offsetX, e.offsetY),
);
canvas.addEventListener("pointerup", (e) =>
  gestures.up(e.pointerId, e.offsetX, e.offsetY, e.timeStamp),
);
canvas.addEventListener("pointercancel", (e) => gestures.cancel(e.pointerId));
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (e.ctrlKey)
      zoomAt(cam, Math.exp(-e.deltaY / 100), e.offsetX, e.offsetY); // trackpad pinch
    else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))
      panBy(cam, -e.deltaX, -e.deltaY);
    else zoomAt(cam, Math.exp(-e.deltaY / 500), e.offsetX, e.offsetY);
    clampToMap(cam, world.map.width, world.map.height);
  },
  { passive: false },
);

// Tap or drag on the minimap to jump the camera there.
function jumpFromMinimap(e) {
  const iso = minimap.toIsoPoint(e.offsetX, e.offsetY);
  cam.x = iso.x;
  cam.y = iso.y;
  clampToMap(cam, world.map.width, world.map.height);
}
miniCanvas.addEventListener("pointerdown", (e) => {
  miniCanvas.setPointerCapture(e.pointerId);
  jumpFromMinimap(e);
});
miniCanvas.addEventListener("pointermove", (e) => {
  if (e.buttons) jumpFromMinimap(e);
});

// Keyboard: arrows or WASD pan, +/- zoom.
const held = new Set();
addEventListener("keydown", (e) => {
  held.add(e.key.toLowerCase());
  if (e.key === "+" || e.key === "=")
    zoomAt(cam, 1.2, cam.width / 2, cam.height / 2);
  if (e.key === "-") zoomAt(cam, 1 / 1.2, cam.width / 2, cam.height / 2);
});
addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
addEventListener("blur", () => held.clear());

function keyboardPan(dt) {
  const speed = (0.8 * dt) / 1; // CSS pixels per ms
  let dx = 0;
  let dy = 0;
  if (held.has("arrowleft") || held.has("a")) dx += speed;
  if (held.has("arrowright") || held.has("d")) dx -= speed;
  if (held.has("arrowup") || held.has("w")) dy += speed;
  if (held.has("arrowdown") || held.has("s")) dy -= speed;
  if (dx || dy) {
    panBy(cam, dx, dy);
    clampToMap(cam, world.map.width, world.map.height);
  }
}

// --- the loop --------------------------------------------------------------

let accumulator = 0;
let last = performance.now();
let paused = false;

function frame(now) {
  const dt = Math.min(now - last, 250);
  last = now;
  cam.width = canvas.clientWidth;
  cam.height = canvas.clientHeight;
  keyboardPan(dt);
  if (!paused) {
    accumulator += dt;
    let ticks = 0;
    while (accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
      step(world);
      accumulator -= TICK_MS;
      ticks++;
    }
    if (ticks === MAX_TICKS_PER_FRAME) accumulator = 0;
  }
  renderer.draw(world, cam, { time: now, selectedId, selectedTile });
  minimap.draw(world, cam);
  requestAnimationFrame(frame);
}

// Pause when the page is hidden (phone locked, app switched).
document.addEventListener("visibilitychange", () => {
  paused = document.hidden;
  last = performance.now();
});

requestAnimationFrame(frame);

// Exposed for debugging in the browser console: inspect `wombattle.world`.
Object.assign(globalThis, { wombattle: { world, cam, settings } });
