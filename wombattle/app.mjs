// Wombattle's entry point: the only module that knows about every layer.
//
// It owns the game loop, which has two clocks running at different speeds:
//
// - The **simulation clock** ticks at a fixed TICKS_PER_SECOND. Real time is
//   added to an accumulator, and whole ticks are taken out of it. This is
//   the "Fix Your Timestep!" pattern, and it's what keeps the game
//   deterministic whatever the frame rate.
// - The **render clock** runs at the display's refresh rate, drawing the
//   world interpolated between the last two ticks.
//
// Input flows one way:
//
//   pointer events → gestures → controller → commands → link → simulation
//                                    ↘ camera / selection (UI only)

import { unitDef } from "./data/factions.mjs";
import { RESOURCE_NODES } from "./data/resources.mjs";
import { TERRAIN } from "./data/terrain.mjs";
import { TICKS_PER_SECOND, TILE } from "./data/tuning.mjs";
import { createLocalLink } from "./net/local.mjs";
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
import { hashWorld } from "./sim/hash.mjs";
import { startMatch, startTiles } from "./sim/match.mjs";
import { step } from "./sim/tick.mjs";
import { getEntity, isUnit, terrainAt } from "./sim/world.mjs";
import {
  emptySelection,
  pruneSelection,
  resolveBox,
  resolveTap,
  selectAll,
} from "./ui/controller.mjs";
import { createGestures } from "./ui/gestures.mjs";

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Never simulate more than this many ticks per frame, so a long stall
 * doesn't freeze the page while it catches up. */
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
const link = createLocalLink(settings);
const humanPlayer = 0;

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($("view"));
const miniCanvas = /** @type {HTMLCanvasElement} */ ($("minimap"));
const info = $("info");
$("seed").textContent = `Map ${seed}`;
$("seed").title = `Add ?seed=${seed} to the URL to replay this map`;

const renderer = createRenderer(canvas);
const minimap = createMinimap(miniCanvas);

// Start the camera over the human player's base.
const home = startTiles(settings)[humanPlayer];
const homeIso = toIso((home.x + 0.5) * TILE, (home.y + 0.5) * TILE);
const cam = createCamera(
  homeIso.x,
  homeIso.y,
  1.4,
  canvas.clientWidth,
  canvas.clientHeight,
);

// --- UI state (never part of the simulation) -------------------------------

let selection = emptySelection();
let selectedTile = /** @type {{ tx: number, ty: number } | null} */ (null);
let marker = /** @type {{ x: number, y: number, at: number } | null} */ (null);
let box =
  /** @type {{ x0: number, y0: number, x1: number, y1: number } | null} */ (
    null
  );
let debug = params.has("debug");
/** Positions at the previous tick, for interpolation. */
let prev = new Map();

function describe() {
  if (selection.units.length > 1)
    return `${selection.units.length} wombats selected · tap the map to move`;
  const id = selection.units[0] ?? selection.inspect;
  if (id !== undefined && id !== null) {
    const e = getEntity(world, id);
    if (!e) return "";
    if (e.kind in RESOURCE_NODES) {
      const def = RESOURCE_NODES[e.kind];
      return `${def.name} · ${e.amount} ${def.gives}`;
    }
    const owner = e.owner === humanPlayer ? "Yours" : `Player ${e.owner + 1}`;
    const hint = e.owner === humanPlayer ? " · tap the map to move" : "";
    return `${unitDef(e.kind).name} · ${owner} · ${e.hp} hp${hint}`;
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
  const text = describe();
  info.textContent = text;
  info.hidden = text === "";
  $("deselect").hidden = selection.units.length === 0;
}

// --- input -------------------------------------------------------------------

const gestures = createGestures({
  onTap(sx, sy, kind) {
    const iso = screenToIso(cam, sx, sy);
    const ground = fromIso(iso.x, iso.y);
    const tile = tileAt(ground.x, ground.y);
    const onMap = terrainAt(world, tile.tx, tile.ty) >= 0;
    const picked = renderer.pick(iso.x, iso.y);
    if (
      !onMap &&
      picked === null &&
      selection.units.length > 0 &&
      kind !== "select"
    )
      return;
    const result = resolveTap(world, humanPlayer, selection, {
      picked,
      x: ground.x,
      y: ground.y,
      kind,
    });
    selection = result.selection;
    selectedTile =
      selection.units.length === 0 && selection.inspect === null && onMap
        ? tile
        : null;
    if (result.command) {
      link.submit(result.command);
      marker = { x: ground.x, y: ground.y, at: performance.now() };
      navigator.vibrate?.(8);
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
  onLongPress() {
    navigator.vibrate?.(12);
  },
  onBox(x0, y0, x1, y1) {
    box = { x0, y0, x1, y1 };
  },
  onBoxEnd(x0, y0, x1, y1) {
    box = null;
    const a = screenToIso(cam, Math.min(x0, x1), Math.min(y0, y1));
    const b = screenToIso(cam, Math.max(x0, x1), Math.max(y0, y1));
    selection = resolveBox(
      world,
      humanPlayer,
      renderer.pickBox(a.x, a.y, b.x, b.y),
    );
    selectedTile = null;
    updateInfo();
  },
  onBoxCancel() {
    box = null;
  },
});

const pointerKind = (e) =>
  e.pointerType !== "mouse"
    ? "touch"
    : e.button === 2
      ? "mouse-right"
      : e.button === 1
        ? "mouse-middle"
        : "mouse-left";

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  gestures.down(e.pointerId, e.offsetX, e.offsetY, e.timeStamp, pointerKind(e));
});
canvas.addEventListener("pointermove", (e) =>
  gestures.move(e.pointerId, e.offsetX, e.offsetY),
);
canvas.addEventListener("pointerup", (e) =>
  gestures.up(e.pointerId, e.offsetX, e.offsetY, e.timeStamp),
);
canvas.addEventListener("pointercancel", (e) => gestures.cancel(e.pointerId));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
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

// Action bar.
function selectArmy() {
  selection = selectAll(world, humanPlayer);
  selectedTile = null;
  updateInfo();
}
function deselect() {
  selection = emptySelection();
  updateInfo();
}
function toggleDebug() {
  debug = !debug;
  $("debug").setAttribute("aria-pressed", String(debug));
}
$("select-all").addEventListener("click", selectArmy);
$("deselect").addEventListener("click", deselect);
$("debug").addEventListener("click", toggleDebug);
$("debug").setAttribute("aria-pressed", String(debug));

// Keyboard: arrows or WASD pan, +/- zoom, "," selects all, Esc deselects,
// backtick toggles the debug overlay.
const held = new Set();
addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  held.add(key);
  if (key === "+" || key === "=")
    zoomAt(cam, 1.2, cam.width / 2, cam.height / 2);
  if (key === "-") zoomAt(cam, 1 / 1.2, cam.width / 2, cam.height / 2);
  if (key === ",") selectArmy();
  if (key === "escape") deselect();
  if (key === "`") toggleDebug();
});
addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
addEventListener("blur", () => held.clear());

function keyboardPan(dt) {
  const speed = 0.8 * dt; // CSS pixels per frame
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

// --- the loop -------------------------------------------------------------

let accumulator = 0;
let last = performance.now();
let paused = false;

function snapshotPositions() {
  const positions = new Map();
  for (const e of world.entities)
    if (isUnit(e)) positions.set(e.id, { x: e.x, y: e.y });
  return positions;
}

function frame(now) {
  const dt = Math.min(now - last, 250);
  last = now;
  cam.width = canvas.clientWidth;
  cam.height = canvas.clientHeight;
  keyboardPan(dt);
  gestures.poll(now);
  if (!paused) {
    accumulator += dt;
    let ticks = 0;
    while (accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
      prev = snapshotPositions();
      step(world, link.takeTick(world.tick));
      accumulator -= TICK_MS;
      ticks++;
    }
    if (ticks === MAX_TICKS_PER_FRAME) accumulator = 0;
  }
  const pruned = pruneSelection(world, selection);
  if (pruned !== selection) {
    selection = pruned;
    updateInfo();
  }
  renderer.draw(world, cam, {
    time: now,
    alpha: paused ? 1 : accumulator / TICK_MS,
    prev,
    selected: new Set(selection.units),
    inspect: selection.inspect,
    selectedTile,
    marker,
    box,
    debug,
  });
  minimap.draw(world, cam);
  requestAnimationFrame(frame);
}

// Pause when the page is hidden (phone locked, app switched).
document.addEventListener("visibilitychange", () => {
  paused = document.hidden;
  last = performance.now();
});

requestAnimationFrame(frame);

// Exposed for debugging in the browser console: `wombattle.replay()` gives
// a record that reproduces this match exactly (see sim/match.mjs).
Object.assign(globalThis, {
  wombattle: {
    world,
    cam,
    settings,
    replay: () => link.record(world.tick, hashWorld(world)),
  },
});
