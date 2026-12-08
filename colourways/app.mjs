// Wires the page to the pure modules. State is an immutable snapshot
// { colours, locks, method } kept in an undo history and mirrored in the URL.

import {
  FORMATS,
  formatColour,
  normaliseHex,
  textColourFor,
} from "./colour.mjs";
import { CATEGORIES, DESIGNS } from "./designs.mjs";
import { extractPalette } from "./extract.mjs";
import {
  DEFAULT_COLOURS,
  MAX_COLOURS,
  METHODS,
  MIN_COLOURS,
  generatePalette,
  mix,
} from "./harmony.mjs";
import { createHistory } from "./history.mjs";
import { roleProperties } from "./roles.mjs";
import {
  EXPORTS,
  decodeHash,
  encodeHash,
  exportPalette,
  paletteText,
} from "./share.mjs";
import { createStore, memoryStorage } from "./store.mjs";

const $ = (selector) => document.querySelector(selector);

function safeStorage() {
  try {
    localStorage.getItem("colourways:probe");
    return localStorage;
  } catch {
    return memoryStorage();
  }
}

const store = createStore(safeStorage());
const prefs = store.prefs();
let format = FORMATS.some((f) => f.id === prefs.format) ? prefs.format : "hex";
let category = prefs.category ?? "All";

// --- State ------------------------------------------------------------------

function initialState() {
  const shared = decodeHash(location.hash);
  if (shared) return { ...shared, method: prefs.method ?? "auto" };
  const method = prefs.method ?? "auto";
  const { colours } = generatePalette({ count: DEFAULT_COLOURS, method });
  return { colours, locks: colours.map(() => false), method };
}

const history = createHistory(initialState());
const state = () => history.current;

function commit(next, { undoable = true } = {}) {
  if (undoable) history.push(next);
  else history.replace(next);
  render();
}

function generate({ base } = {}) {
  const { colours, locks, method } = state();
  const locked = colours.map((c, i) => (locks[i] ? c : null));
  if (base) {
    // Seed the harmony with the chosen colour in the first unlocked slot.
    const slot = locked.indexOf(null);
    if (slot === -1) return toast("Unlock a colour first");
    locked[slot] = base;
  }
  const result = generatePalette({ count: colours.length, method, locked });
  commit({ colours: result.colours, locks: [...locks], method });
}

function setCount(count) {
  const { colours, locks, method } = state();
  if (count < MIN_COLOURS || count > MAX_COLOURS) return;
  if (count < colours.length) {
    // Drop the last unlocked colour, or the last colour if all are locked.
    const index =
      locks.lastIndexOf(false) === -1
        ? colours.length - 1
        : locks.lastIndexOf(false);
    return removeAt(index);
  }
  insertAt(colours.length);
}

/** Inserts a colour at `index`, blended from its neighbours where it has two. */
function insertAt(index) {
  const { colours, locks, method } = state();
  if (colours.length >= MAX_COLOURS) return;
  const before = colours[index - 1];
  const after = colours[index];
  let colour;
  if (before && after) colour = mix(before, after);
  else {
    // At either end: generate only the new slot, keeping every other colour.
    const locked = colours.toSpliced(index, 0, null);
    colour = generatePalette({ count: locked.length, method, locked }).colours[
      index
    ];
  }
  commit({
    colours: colours.toSpliced(index, 0, colour),
    locks: locks.toSpliced(index, 0, false),
    method,
  });
}

function removeAt(index) {
  const { colours, locks, method } = state();
  if (colours.length <= MIN_COLOURS) return;
  commit({
    colours: colours.toSpliced(index, 1),
    locks: locks.toSpliced(index, 1),
    method,
  });
}

function toggleLock(index) {
  const { colours, locks, method } = state();
  commit({ colours, locks: locks.with(index, !locks[index]), method });
}

function setColour(index, hex, options) {
  const { colours, locks, method } = state();
  commit({ colours: colours.with(index, hex), locks, method }, options);
}

function loadPalette(colours) {
  commit({
    colours: [...colours],
    locks: colours.map(() => false),
    method: state().method,
  });
}

// --- Feedback -----------------------------------------------------------------

let toastTimer;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1600);
}

async function copy(text, label = text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${label}`);
  } catch {
    toast("Couldn’t copy; your browser blocked the clipboard");
  }
}

// --- Rendering ----------------------------------------------------------------

const swatches = $("#swatches");
const template = $("#swatch-template");

function insertButton(index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "insert";
  button.dataset.index = index;
  button.title = "Add a colour here";
  button.innerHTML = `<span aria-hidden="true">+</span><span class="visually-hidden">Add a colour here</span>`;
  return button;
}

function renderSwatches() {
  const { colours, locks } = state();
  const full = colours.length >= MAX_COLOURS;
  const nodes = [];
  colours.forEach((hex, i) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.dataset.index = i;
    node.style.setProperty("--swatch", hex);
    node.style.setProperty("--ink", textColourFor(hex));
    node.setAttribute(
      "aria-label",
      `Colour ${i + 1}, ${formatColour(hex, format)}${locks[i] ? ", locked" : ""}`,
    );
    const code = node.querySelector(".code");
    code.textContent = formatColour(hex, format);
    code.dataset.format = format;
    const lock = node.querySelector(".lock");
    lock.setAttribute("aria-pressed", String(locks[i]));
    lock.title = locks[i] ? "Unlock (L)" : "Lock (L)";
    node.classList.toggle("locked", locks[i]);
    node.querySelector("input[type=color]").value = hex;
    node.querySelector(".remove").disabled = colours.length <= MIN_COLOURS;
    if (i > 0 && !full) node.append(insertButton(i));
    nodes.push(node);
  });
  swatches.replaceChildren(...nodes);
  swatches.style.setProperty("--count", colours.length);
}

function renderToolbar() {
  const { colours, method } = state();
  $("#count").textContent = colours.length;
  $("#fewer").disabled = colours.length <= MIN_COLOURS;
  $("#more").disabled = colours.length >= MAX_COLOURS;
  $("#undo").disabled = !history.canUndo;
  $("#redo").disabled = !history.canRedo;
  $("#method").value = method;
  $("#format").value = format;
  const saved = store.isSaved(colours);
  $("#save").setAttribute("aria-pressed", String(saved));
  $("#save .heart").textContent = saved ? "♥" : "♡";
  $("#save").title = saved ? "Remove from saved (S)" : "Save palette (S)";
}

function renderDesigns() {
  const panel = $("#designs");
  for (const [name, value] of Object.entries(roleProperties(state().colours))) {
    panel.style.setProperty(name, value);
  }
}

function renderSaved() {
  const entries = store.list();
  const current = state().colours.join();
  $("#saved-empty").hidden = entries.length > 0;
  $("#saved-list").replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      item.className = "saved-item";
      item.classList.toggle("current", entry.colours.join() === current);
      const load = document.createElement("button");
      load.type = "button";
      load.className = "strip";
      load.dataset.load = entry.id;
      load.title = `Open ${paletteText(entry.colours).replaceAll("\n", " ")}`;
      for (const hex of entry.colours) {
        const chip = document.createElement("span");
        chip.style.setProperty("--chip", hex);
        load.append(chip);
      }
      const meta = document.createElement("span");
      meta.className = "saved-meta";
      meta.textContent = new Date(entry.savedAt).toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const copyButton = document.createElement("button");
      copyButton.type = "button";
      copyButton.className = "link";
      copyButton.dataset.copy = entry.id;
      copyButton.textContent = "Copy";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "link danger";
      remove.dataset.remove = entry.id;
      remove.textContent = "Delete";
      item.append(load, meta, copyButton, remove);
      return item;
    }),
  );
}

function render() {
  const { colours, locks } = state();
  renderSwatches();
  renderToolbar();
  if (!$("#visualise-panel").hidden) renderDesigns();
  if (!$("#saved-panel").hidden) renderSaved();
  window.history.replaceState(null, "", encodeHash(colours, locks));
  document.title = `${colours.map((c) => c.slice(1)).join(" ")} · Colourways`;
}

// --- Toolbar ------------------------------------------------------------------

$("#method").append(...METHODS.map((m) => new Option(m.label, m.id)));
$("#format").append(...FORMATS.map((f) => new Option(f.label, f.id)));

$("#generate").addEventListener("click", () => generate());
$("#method").addEventListener("change", (event) => {
  store.setPref("method", event.target.value);
  const { colours, locks } = state();
  commit({ colours, locks, method: event.target.value }, { undoable: false });
  generate();
});
$("#base").addEventListener("change", (event) =>
  generate({ base: event.target.value }),
);
$("#fewer").addEventListener("click", () =>
  setCount(state().colours.length - 1),
);
$("#more").addEventListener("click", () =>
  setCount(state().colours.length + 1),
);
$("#format").addEventListener("change", (event) => {
  format = event.target.value;
  store.setPref("format", format);
  render();
});
$("#copy-palette").addEventListener("click", () =>
  copy(
    paletteText(state().colours, format),
    `${state().colours.length} colours`,
  ),
);
$("#undo").addEventListener("click", () => {
  history.undo();
  render();
});
$("#redo").addEventListener("click", () => {
  history.redo();
  render();
});

function toggleSaved() {
  const { colours } = state();
  if (store.isSaved(colours)) {
    store.removeColours(colours);
    toast("Removed from saved");
  } else {
    store.save(colours);
    toast("Saved");
  }
  render();
}
$("#save").addEventListener("click", toggleSaved);

// --- Swatches -------------------------------------------------------------------

swatches.addEventListener("click", (event) => {
  const insert = event.target.closest(".insert");
  if (insert) return insertAt(Number(insert.dataset.index));
  const swatch = event.target.closest(".swatch");
  if (!swatch) return;
  const index = Number(swatch.dataset.index);
  const hex = state().colours[index];
  if (event.target.closest(".lock")) toggleLock(index);
  else if (event.target.closest(".remove")) removeAt(index);
  else if (event.target.closest(".copy, .code"))
    copy(formatColour(hex, format));
});

// Live preview while dragging in the colour picker; one undo step on release.
swatches.addEventListener("input", (event) => {
  const swatch = event.target.closest(".swatch");
  if (!swatch || event.target.type !== "color") return;
  const index = Number(swatch.dataset.index);
  if (!swatch.dataset.editing) {
    swatch.dataset.editing = "true";
    history.push(state());
  }
  const { colours, locks, method } = state();
  history.replace({
    colours: colours.with(index, event.target.value),
    locks,
    method,
  });
  // Update in place so the open picker isn't destroyed by a re-render.
  swatch.style.setProperty("--swatch", event.target.value);
  swatch.style.setProperty("--ink", textColourFor(event.target.value));
  swatch.querySelector(".code").textContent = formatColour(
    event.target.value,
    format,
  );
});
swatches.addEventListener("change", (event) => {
  const swatch = event.target.closest(".swatch");
  if (!swatch || event.target.type !== "color") return;
  const index = Number(swatch.dataset.index);
  if (!swatch.dataset.editing) setColour(index, event.target.value);
  else render();
});

/** The swatch under the pointer or holding focus, for keyboard shortcuts. */
let hovered = null;
swatches.addEventListener("pointerover", (event) => {
  hovered = event.target.closest(".swatch");
});
swatches.addEventListener("pointerleave", () => {
  hovered = null;
});
function activeIndex() {
  const swatch = document.activeElement?.closest?.(".swatch") ?? hovered;
  return swatch?.isConnected ? Number(swatch.dataset.index) : null;
}

// --- Panels -----------------------------------------------------------------------

const panels = { visualise: $("#visualise-panel"), saved: $("#saved-panel") };
const panelButtons = {
  visualise: $("#show-visualise"),
  saved: $("#show-saved"),
};

function showPanel(name) {
  for (const [key, panel] of Object.entries(panels)) {
    const open = key === name && panel.hidden;
    panel.hidden = !open;
    panelButtons[key].setAttribute("aria-pressed", String(open));
  }
  document.body.classList.toggle(
    "panel-open",
    Object.values(panels).some((p) => !p.hidden),
  );
  render();
}
panelButtons.visualise.addEventListener("click", () => showPanel("visualise"));
panelButtons.saved.addEventListener("click", () => showPanel("saved"));
document.addEventListener("click", (event) => {
  const close = event.target.closest("[data-close]");
  if (close) showPanel(null);
});

// Visualise
$("#design-category").append(
  new Option("All designs", "All"),
  ...CATEGORIES.map((c) => new Option(c, c)),
);
$("#design-category").value = CATEGORIES.includes(category) ? category : "All";
function renderDesignList() {
  const list = DESIGNS.filter(
    (d) => category === "All" || d.category === category,
  );
  $("#designs").innerHTML = list
    .map(
      (d) =>
        `<figure class="design">${d.svg}<figcaption>${d.label}</figcaption></figure>`,
    )
    .join("");
}
$("#design-category").addEventListener("change", (event) => {
  category = event.target.value;
  store.setPref("category", category);
  renderDesignList();
});
renderDesignList();

// Saved
$("#saved-list").addEventListener("click", (event) => {
  const entries = store.list();
  const find = (id) => entries.find((e) => e.id === id);
  const target = event.target.closest(
    "[data-load], [data-copy], [data-remove]",
  );
  if (!target) return;
  if (target.dataset.load) loadPalette(find(target.dataset.load).colours);
  if (target.dataset.copy)
    copy(paletteText(find(target.dataset.copy).colours, format), "palette");
  if (target.dataset.remove) {
    store.remove(target.dataset.remove);
    render();
  }
});

function download(text, filename, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: filename,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("#backup").addEventListener("click", () => {
  const date = new Date().toISOString().slice(0, 10);
  download(store.exportJson(), `colourways-${date}.json`, "application/json");
});
$("#restore").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    const added = store.importJson(await file.text());
    toast(added === 1 ? "Imported 1 palette" : `Imported ${added} palettes`);
    render();
  } catch {
    toast("That file isn’t a Colourways backup");
  }
});

// --- Export -----------------------------------------------------------------------

const exportDialog = $("#export-dialog");
let exportKind = "text";
$("#export-kinds").append(
  ...EXPORTS.map((kind) => {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "radio";
    button.dataset.kind = kind.id;
    button.textContent = kind.label;
    return button;
  }),
);
function renderExport() {
  for (const button of $("#export-kinds").children) {
    button.setAttribute(
      "aria-checked",
      String(button.dataset.kind === exportKind),
    );
  }
  $("#export-text").value = exportPalette(exportKind, state().colours, format);
}
$("#export-kinds").addEventListener("click", (event) => {
  const button = event.target.closest("[data-kind]");
  if (!button) return;
  exportKind = button.dataset.kind;
  renderExport();
});
$("#export").addEventListener("click", () => {
  renderExport();
  exportDialog.showModal();
});
$("#export-copy").addEventListener("click", () =>
  copy($("#export-text").value, "export"),
);
$("#export-download").addEventListener("click", () => {
  const kind = EXPORTS.find((k) => k.id === exportKind);
  const name = state()
    .colours.map((c) => c.slice(1))
    .join("-");
  download($("#export-text").value, `${name}.${kind.extension}`, kind.mime);
});

// --- Image ------------------------------------------------------------------------

const imageDialog = $("#image-dialog");
let imagePixels = null;
let imageResult = [];

async function readImage(file) {
  if (!file?.type.startsWith("image/")) return toast("That isn’t an image");
  try {
    const bitmap = await createImageBitmap(file);
    // A small copy is plenty for clustering and keeps it instant.
    const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)),
    );
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    imagePixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    bitmap.close();
    const preview = $("#image-preview");
    URL.revokeObjectURL(preview.src);
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
    $("#drop-hint").hidden = true;
    extractFromImage();
  } catch {
    toast("Couldn’t read that image");
  }
}

function extractFromImage() {
  if (!imagePixels) return;
  imageResult = extractPalette(imagePixels, state().colours.length);
  if (imageResult.length === 1)
    imageResult.push(mix(imageResult[0], "#ffffff", 0.6));
  $("#image-colours").replaceChildren(
    ...imageResult.map((hex) => {
      const chip = document.createElement("span");
      chip.style.setProperty("--chip", hex);
      chip.title = hex;
      return chip;
    }),
  );
  $("#image-use").disabled = imageResult.length < MIN_COLOURS;
  $("#image-reroll").disabled = false;
}

$("#image").addEventListener("click", () => {
  if (imagePixels) extractFromImage();
  imageDialog.showModal();
});
$("#image-file").addEventListener("change", (event) =>
  readImage(event.target.files[0]),
);
$("#image-reroll").addEventListener("click", extractFromImage);
imageDialog.addEventListener("close", () => {
  if (imageDialog.returnValue === "use" && imageResult.length >= MIN_COLOURS)
    loadPalette(imageResult);
});
const dropzone = $("#dropzone");
dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("over");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("over"));
dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("over");
  readImage(event.dataTransfer.files[0]);
});
document.addEventListener("paste", (event) => {
  const file = [...event.clipboardData.files].find((f) =>
    f.type.startsWith("image/"),
  );
  if (file) {
    if (!imageDialog.open) imageDialog.showModal();
    readImage(file);
    return;
  }
  // Pasting a hex code into the page replaces the active (or first unlocked) colour.
  const hex = normaliseHex(event.clipboardData.getData("text"));
  if (hex && !event.target.closest("input, textarea, select")) {
    const index = activeIndex() ?? Math.max(0, state().locks.indexOf(false));
    setColour(index, hex);
  }
});

// --- Full screen --------------------------------------------------------------------

function setFullscreen(on) {
  document.body.classList.toggle("fullscreen", on);
  $("#exit-fullscreen").hidden = !on;
}
$("#fullscreen").addEventListener("click", () => setFullscreen(true));
$("#exit-fullscreen").addEventListener("click", () => setFullscreen(false));

// --- Keyboard -----------------------------------------------------------------------

document.addEventListener("keydown", (event) => {
  if (
    event.target.closest("input, textarea, select, dialog") ||
    document.querySelector("dialog[open]")
  )
    return;
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && key === "z") {
    event.preventDefault();
    event.shiftKey ? history.redo() : history.undo();
    return render();
  }
  if (mod || event.altKey) return;
  if (event.key === " " && !event.target.closest("button")) {
    event.preventDefault();
    generate();
  } else if (key === "l" && activeIndex() !== null) toggleLock(activeIndex());
  else if (key === "c" && activeIndex() !== null)
    copy(formatColour(state().colours[activeIndex()], format));
  else if (key === "s") toggleSaved();
  else if (key === "f")
    setFullscreen(!document.body.classList.contains("fullscreen"));
  else if (event.key === "Escape") setFullscreen(false);
});

// Shared links that change after load (e.g. pasted into the address bar).
window.addEventListener("hashchange", () => {
  const shared = decodeHash(location.hash);
  if (
    shared &&
    encodeHash(shared.colours, shared.locks) !==
      encodeHash(state().colours, state().locks)
  ) {
    commit({ ...shared, method: state().method });
  }
});

render();
