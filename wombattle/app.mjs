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

import { BUILDINGS } from "./data/buildings.mjs";
import { FACTIONS, unitDef } from "./data/factions.mjs";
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
import { placementProblem } from "./sim/commands.mjs";
import { hashWorld } from "./sim/hash.mjs";
import { startMatch, startTiles } from "./sim/match.mjs";
import { step } from "./sim/tick.mjs";
import { canAfford } from "./sim/players.mjs";
import { getEntity, isBuilding, isUnit, terrainAt } from "./sim/world.mjs";
import {
  emptySelection,
  findSource,
  idleWorkers,
  pruneSelection,
  resolveBox,
  resolveTap,
  selectAll,
  selectSameKind,
  tapIntent,
} from "./ui/controller.mjs";
import { createGestures } from "./ui/gestures.mjs";
import { createGuide } from "./ui/guide.mjs";
import { createHud, shortfall } from "./ui/hud.mjs";
import { createRace } from "./ui/report.mjs";
import { interpretWheel } from "./ui/wheel.mjs";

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
  1.3,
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

/** "Tap" on touch, "Click" with a mouse: hints use the player's own words. */
let usingTouch = matchMedia("(pointer: coarse)").matches;

/**
 * Building placement mode: a see-through "ghost" follows the pointer (or,
 * on touch, sits where you last tapped) until it's placed or cancelled.
 * @type {{ kind: string, tx: number, ty: number, ok: boolean, problem: string | null, shown: boolean } | null}
 */
let placing = null;

const hud = createHud(
  { resources: $("resources"), panel: $("panel"), notice: $("notice") },
  (action) => panelAction(action),
);

const race = createRace(world, humanPlayer, seed, {
  advance: (age) => link.submit({ player: humanPlayer, type: "advance", age }),
  place: (kind) => {
    if (!selection.units.length) selectAllUnits();
    startPlacing(kind);
  },
  focus: (site) => {
    placing = null;
    lookAt(site);
  },
  notice: hud.notice,
});
race.update();
const guide = createGuide(world, humanPlayer, cam, params.has("tutorial"), () =>
  toggleHelp(false),
);

function updateHud() {
  hud.update(world, humanPlayer, selection, {
    placing:
      placing && !placing.shown
        ? {
            ...placing,
            problem: `${usingTouch ? "tap" : "click"} where it should go`,
          }
        : placing,
    touch: usingTouch,
    selectedTile,
  });
  $("deselect").hidden =
    selection.units.length === 0 && selection.building === null && !placing;
  const idle = idleWorkers(world, humanPlayer).length;
  const idleButton = $("idle");
  idleButton.hidden = idle === 0;
  const label = `Idle ${idle}`;
  if (idleButton.textContent !== label) idleButton.textContent = label;
  guide.update(selection, placing, usingTouch);
}

/** Buttons in the context panel. */
function panelAction({ type, kind, index }) {
  const player = world.players[humanPlayer];
  if (type === "place" && kind) {
    const cost = BUILDINGS[kind].cost;
    if (!canAfford(player, cost)) {
      hud.notice(`Need ${shortfall(player, cost)}`);
      return;
    }
    startPlacing(kind);
  } else if (type === "train" && kind && selection.building !== null) {
    const cost = unitDef(kind).cost;
    if (!canAfford(player, cost)) {
      hud.notice(`Need ${shortfall(player, cost)}`);
      return;
    }
    link.submit({
      player: humanPlayer,
      type: "train",
      building: selection.building,
      kind,
    });
    navigator.vibrate?.(8);
  } else if (
    type === "cancel" &&
    index !== undefined &&
    selection.building !== null
  ) {
    link.submit({
      player: humanPlayer,
      type: "cancel",
      building: selection.building,
      index,
    });
  } else if (type === "stop" && selection.units.length > 0) {
    link.submit({ player: humanPlayer, type: "stop", units: selection.units });
  } else if (type === "confirm") {
    confirmPlacing(false);
  } else if (type === "cancelPlace") {
    placing = null;
  }
  updateHud();
}

function startPlacing(kind) {
  placing = { kind, tx: 0, ty: 0, ok: false, problem: null, shown: false };
  // On desktop the ghost follows the pointer straight away.
  if (!usingTouch && hover) movePlacing(hover.x, hover.y);
}

/** Moves the ghost so the building is centred under a screen point. */
function movePlacing(sx, sy) {
  if (!placing) return;
  const { ground } = probe(sx, sy);
  const size = BUILDINGS[placing.kind].size;
  // Centre the footprint on the pointer: round to the nearest corner for
  // even sizes, the nearest tile for odd ones.
  const tx = Math.floor(ground.x / TILE - size / 2 + (size % 2 ? 0 : 0.5));
  const ty = Math.floor(ground.y / TILE - size / 2 + (size % 2 ? 0 : 0.5));
  placing.tx = tx;
  placing.ty = ty;
  placing.shown = true;
  placing.problem = placementProblem(world, placing.kind, tx, ty);
  placing.ok = placing.problem === null;
}

/** Places the ghost with the selected workers (or idle ones near it). */
function confirmPlacing(keepPlacing) {
  if (!placing || !placing.shown) return;
  if (!placing.ok) {
    hud.notice(placing.problem ?? "Can't build there");
    return;
  }
  const player = world.players[humanPlayer];
  const cost = BUILDINGS[placing.kind].cost;
  if (!canAfford(player, cost)) {
    hud.notice(`Need ${shortfall(player, cost)}`);
    placing = null;
    return;
  }
  const builders = selection.units.filter((id) => {
    const e = getEntity(world, id);
    return isUnit(e) && unitDef(e.kind).worker;
  });
  if (builders.length === 0) {
    hud.notice("Select some wombats to build it");
    placing = null;
    return;
  }
  link.submit({
    player: humanPlayer,
    type: "build",
    units: builders,
    kind: placing.kind,
    tx: placing.tx,
    ty: placing.ty,
  });
  const size = BUILDINGS[placing.kind].size;
  marker = {
    x: (placing.tx + size / 2) * TILE,
    y: (placing.ty + size / 2) * TILE,
    at: performance.now(),
  };
  navigator.vibrate?.(10);
  // Keep placing (Shift-click) only if another is affordable.
  // The command lands next tick, so check we could afford a second one.
  const twice = Object.fromEntries(
    Object.entries(cost).map(([r, n]) => [r, n * 2]),
  );
  const unique = placing.kind === FACTIONS[player.faction].landmark;
  if (!keepPlacing || unique || !canAfford(player, twice)) placing = null;
}

// --- input -------------------------------------------------------------------

/** Where a screen point lands: the entity drawn there and the ground under it. */
function probe(sx, sy) {
  const iso = screenToIso(cam, sx, sy);
  const ground = fromIso(iso.x, iso.y);
  const tile = tileAt(ground.x, ground.y);
  const onMap = terrainAt(world, tile.tx, tile.ty) >= 0;
  return { picked: renderer.pick(iso.x, iso.y), ground, tile, onMap };
}

/** Screen rectangle → ids of entities whose feet are inside it. */
function idsInScreenRect(x0, y0, x1, y1) {
  const a = screenToIso(cam, Math.min(x0, x1), Math.min(y0, y1));
  const b = screenToIso(cam, Math.max(x0, x1), Math.max(y0, y1));
  return renderer.pickBox(a.x, a.y, b.x, b.y);
}

/** For double-click detection: the last primary click on one of our units. */
let lastClick = { id: -1, at: -Infinity };
const DOUBLE_CLICK_MS = 350;

const gestures = createGestures({
  onTap(sx, sy, button, add) {
    if (placing) {
      if (button === "secondary") {
        placing = null;
      } else if (usingTouch) {
        // Touch: the first tap positions the ghost; tapping it again places.
        const before = placing.shown ? `${placing.tx},${placing.ty}` : "";
        movePlacing(sx, sy);
        if (before === `${placing.tx},${placing.ty}`) confirmPlacing(false);
      } else {
        movePlacing(sx, sy);
        confirmPlacing(add);
      }
      updateHud();
      return;
    }
    const { picked, ground, tile, onMap } = probe(sx, sy);
    // Clicking off the map with units selected shouldn't send them to the edge.
    if (!onMap && picked === null && selection.units.length > 0) return;

    const now = performance.now();
    if (
      button === "primary" &&
      !add &&
      picked !== null &&
      picked === lastClick.id &&
      now - lastClick.at < DOUBLE_CLICK_MS
    ) {
      const same = selectSameKind(
        world,
        humanPlayer,
        picked,
        idsInScreenRect(0, 0, cam.width, cam.height),
      );
      if (same) {
        selection = same;
        selectedTile = null;
        lastClick = { id: -1, at: -Infinity };
        updateHud();
        return;
      }
    }
    lastClick = { id: picked ?? -1, at: now };

    const result = resolveTap(world, humanPlayer, selection, {
      picked,
      x: ground.x,
      y: ground.y,
      button,
      add,
    });
    selection = result.selection;
    const nothing =
      selection.units.length === 0 &&
      selection.building === null &&
      selection.inspect === null;
    selectedTile = nothing && onMap ? tile : null;
    if (result.command) {
      link.submit(result.command);
      // Mark the target: the tapped thing, or the ground.
      const target = picked === null ? undefined : getEntity(world, picked);
      const at =
        target && result.intent !== "move" && result.intent !== "rally"
          ? target
          : ground;
      marker = { x: at.x, y: at.y, at: now };
      navigator.vibrate?.(8);
    }
    updateHud();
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
  onBoxEnd(x0, y0, x1, y1, add) {
    box = null;
    selection = resolveBox(
      world,
      humanPlayer,
      idsInScreenRect(x0, y0, x1, y1),
      selection,
      add,
    );
    selectedTile = null;
    updateHud();
  },
  onBoxCancel() {
    box = null;
  },
  onGestureEnd() {
    updateCursor();
  },
});

// Space + drag pans, as in design tools; tracked here for the press kind.
let spaceHeld = false;

/**
 * Classifies a pointer press. On a Mac, Ctrl-click is the system's right
 * click, and a two-finger trackpad tap already arrives as button 2.
 *
 * @returns {import("./ui/gestures.mjs").PressKind}
 */
function pressKind(e) {
  if (e.pointerType === "touch") return "touch";
  if (e.button === 1 || (e.button === 0 && spaceHeld)) return "pan";
  if (e.button === 2 || (e.button === 0 && e.ctrlKey && isMac))
    return "secondary";
  return "primary";
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const addModifier = (e) => e.shiftKey || e.metaKey || (e.ctrlKey && !isMac);

canvas.addEventListener("pointerdown", (e) => {
  usingTouch = e.pointerType === "touch";
  if (e.button > 2) return; // back/forward buttons
  // Capture keeps moves coming if the finger leaves the canvas. It throws for
  // a pointer the browser already considers released, which is harmless.
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {}
  gestures.down(
    e.pointerId,
    e.offsetX,
    e.offsetY,
    e.timeStamp,
    pressKind(e),
    addModifier(e),
  );
  updateCursor();
  if (e.button === 1) e.preventDefault(); // no autoscroll
});
canvas.addEventListener("pointermove", (e) => {
  gestures.move(e.pointerId, e.offsetX, e.offsetY);
  hover = { x: e.offsetX, y: e.offsetY };
  if (placing && e.pointerType !== "touch" && !gestures.panning)
    movePlacing(e.offsetX, e.offsetY);
  updateCursor();
});
canvas.addEventListener("pointerup", (e) =>
  gestures.up(e.pointerId, e.offsetX, e.offsetY, e.timeStamp),
);
canvas.addEventListener("pointercancel", (e) => gestures.cancel(e.pointerId));
canvas.addEventListener("pointerleave", () => (hover = null));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Trackpad scroll pans, pinch zooms (see ui/wheel.mjs).
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const action = interpretWheel(e, cam.height);
    if (action.type === "zoom")
      zoomAt(cam, action.factor, e.offsetX, e.offsetY);
    else panBy(cam, action.dx, action.dy);
    clampToMap(cam, world.map.width, world.map.height);
  },
  { passive: false },
);

// Safari reports trackpad pinches as gesture events instead of ctrl+wheel.
let gestureScale = 1;
canvas.addEventListener("gesturestart", (e) => {
  e.preventDefault();
  gestureScale = 1;
});
canvas.addEventListener("gesturechange", (e) => {
  e.preventDefault();
  const ge = /** @type {any} */ (e);
  const rect = canvas.getBoundingClientRect();
  zoomAt(
    cam,
    ge.scale / gestureScale,
    ge.clientX - rect.left,
    ge.clientY - rect.top,
  );
  gestureScale = ge.scale;
  clampToMap(cam, world.map.width, world.map.height);
});
canvas.addEventListener("gestureend", (e) => e.preventDefault());

// The cursor previews what a click would do, so the controls explain
// themselves: a pointer over your units, a crosshair where a click would
// send them, a grab hand while panning.
let hover = /** @type {{ x: number, y: number } | null} */ (null);
function updateCursor() {
  let cursor = "default";
  if (gestures.panning) cursor = "grabbing";
  else if (spaceHeld) cursor = "grab";
  else if (placing) cursor = placing.ok ? "copy" : "not-allowed";
  else if (hover) {
    const { picked, ground, onMap } = probe(hover.x, hover.y);
    const intent = tapIntent(
      world,
      humanPlayer,
      selection,
      picked,
      ground,
      "primary",
    );
    if (
      intent === "select" ||
      intent === "selectBuilding" ||
      (intent === "inspect" && picked !== null)
    )
      cursor = "pointer";
    else if (intent === "gather" || intent === "water" || intent === "repair")
      cursor = "cell";
    else if (
      (intent === "move" || intent === "rally") &&
      (onMap || picked !== null)
    )
      cursor = "crosshair";
  }
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
}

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
miniCanvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Action bar.
function selectAllUnits() {
  selection = selectAll(world, humanPlayer);
  selectedTile = null;
  updateHud();
}
function deselect() {
  if (placing) placing = null;
  else {
    selection = emptySelection();
    selectedTile = null;
  }
  updateHud();
}

/** Centres the camera on an entity. */
function lookAt(e) {
  const p = toIso(e.x, e.y);
  cam.x = p.x;
  cam.y = p.y;
  clampToMap(cam, world.map.width, world.map.height);
}

/** Cycles through idle workers, one per press, and looks at each. */
let idleCursor = 0;
function nextIdle() {
  const idle = idleWorkers(world, humanPlayer);
  if (idle.length === 0) return;
  const id = idle[idleCursor++ % idle.length];
  selection = { ...emptySelection(), units: [id] };
  selectedTile = null;
  placing = null;
  const e = getEntity(world, id);
  if (e) lookAt(e);
  updateHud();
}

/** Selects the home building (the Den) and looks at it. */
function selectHome() {
  const den = world.entities.find(
    (e) =>
      isBuilding(e) &&
      e.owner === humanPlayer &&
      BUILDINGS[e.kind].trains.length > 0 &&
      e.done,
  );
  if (!den) return;
  selection = { ...emptySelection(), building: den.id };
  selectedTile = null;
  placing = null;
  lookAt(den);
  updateHud();
}
function toggleDebug() {
  debug = !debug;
  $("debug").setAttribute("aria-pressed", String(debug));
}
function toggleHelp(force) {
  const help = $("help");
  help.hidden = force === undefined ? !help.hidden : !force;
  // Show the controls for whatever the player last used.
  for (const el of help.querySelectorAll("[data-device]")) {
    /** @type {HTMLElement} */ (el).hidden =
      (el.getAttribute("data-device") === "touch") !== usingTouch;
  }
}
$("resources").addEventListener("click", (event) => {
  const key = event.target.closest("[data-find]")?.dataset.find;
  if (!key) return;
  const from = getEntity(world, selection.units[0] ?? selection.building) ?? {
    x: (home.x + 0.5) * TILE,
    y: (home.y + 0.5) * TILE,
  };
  const source = findSource(world, humanPlayer, key, from);
  if (!source) {
    hud.notice(
      key === "grubs" ? "No grubs left — plant a Garden" : `No ${key} left`,
    );
    return;
  }
  lookAt(source);
  guide.pointTo(key, source);
  marker = { x: source.x, y: source.y, at: performance.now() };
  hud.notice(
    `Nearest ${key} · ${selection.units.length ? (usingTouch ? "Tap" : "Click") : "Select workers, then choose"} the source to gather`,
  );
});
$("select-all").addEventListener("click", selectAllUnits);
$("idle").addEventListener("click", nextIdle);
$("home").addEventListener("click", selectHome);
$("deselect").addEventListener("click", deselect);
$("debug").addEventListener("click", toggleDebug);
$("debug").setAttribute("aria-pressed", String(debug));
$("help-button").addEventListener("click", () => toggleHelp());
$("help-close").addEventListener("click", () => toggleHelp(false));

// Keyboard: arrows or WASD pan, +/- zoom, ⌘A / Ctrl+A selects all, Esc
// deselects (or closes help), ? shows the controls, backtick toggles debug.
const held = new Set();
addEventListener("keydown", (e) => {
  if (race.open) return;
  const key = e.key.toLowerCase();
  if (
    e.target instanceof HTMLElement &&
    e.target.closest("button") &&
    (key === " " || key === "enter")
  )
    return;
  if (key === " ") {
    e.preventDefault();
    spaceHeld = true;
    updateCursor();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && key === "a") {
    e.preventDefault();
    selectAllUnits();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  held.add(key);
  if (key === "+" || key === "=")
    zoomAt(cam, 1.25, cam.width / 2, cam.height / 2);
  if (key === "-") zoomAt(cam, 1 / 1.25, cam.width / 2, cam.height / 2);
  if (key === "escape") {
    if (!$("help").hidden) toggleHelp(false);
    else deselect();
  }
  if (key === ".") nextIdle();
  if (key === "h") selectHome();
  if (key === "enter" && placing) confirmPlacing(false);
  if (key === "?") toggleHelp();
  if (key === "`") toggleDebug();
});
addEventListener("keyup", (e) => {
  const key = e.key.toLowerCase();
  held.delete(key);
  if (key === " ") {
    spaceHeld = false;
    updateCursor();
  }
});
addEventListener("blur", () => {
  held.clear();
  spaceHeld = false;
});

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

/** The selected building's rally point, for drawing. */
function selectedRally() {
  const b =
    selection.building === null
      ? undefined
      : getEntity(world, selection.building);
  return isBuilding(b) && b.rally ? { x: b.rally.x, y: b.rally.y } : null;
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
  if (!race.open) {
    keyboardPan(dt);
    gestures.poll(now);
  }
  if (!paused && !race.open && link.started) {
    accumulator += dt;
    let ticks = 0;
    while (accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
      prev = snapshotPositions();
      const rejected = step(world, link.takeTick(world.tick));
      if (rejected.length) hud.notice(rejected[0].reason);
      race.update();
      accumulator -= TICK_MS;
      ticks++;
      if (world.winner !== null) break;
    }
    if (ticks === MAX_TICKS_PER_FRAME) accumulator = 0;
  }
  selection = pruneSelection(world, selection);
  // The HUD patches numbers in place, so updating every frame is cheap.
  updateHud();
  renderer.draw(world, cam, {
    time: now,
    alpha: paused || world.winner !== null ? 1 : accumulator / TICK_MS,
    prev,
    selected: new Set(
      selection.building === null ? selection.units : [selection.building],
    ),
    inspect: selection.inspect,
    ghost: placing && placing.shown ? placing : null,
    rally: selectedRally(),
    selectedTile,
    marker,
    box,
    debug,
  });
  minimap.draw(world, cam);
  if (world.winner === null) requestAnimationFrame(frame);
}

// Pause when the page is hidden (phone locked, app switched).
document.addEventListener("visibilitychange", () => {
  paused = document.hidden;
  last = performance.now();
});

updateHud();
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
