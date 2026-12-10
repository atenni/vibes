// Wires the page to the catalogue. Views: the plates (by family, spectrum,
// lightness or A–Z), the map, a detail dialog and Drift.

import {
  COLOURS,
  SORTS,
  arrange,
  displayName,
  driftOrder,
  findColour,
  huePosition,
  mapPosition,
  neighbours,
  spectrum,
} from "./catalogue.mjs";
import { codes, inkFor, mix } from "./colour.mjs";
import { ORDERS, PACES, captionIndex, driftPhase, wrap } from "./drift.mjs";
import { HTML_COLOURS } from "./names.mjs";

const $ = (selector) => document.querySelector(selector);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function readPrefs() {
  try {
    return JSON.parse(localStorage.getItem("rebecca-purple") ?? "{}") ?? {};
  } catch {
    return {};
  }
}
const prefs = readPrefs();
function savePref(key, value) {
  prefs[key] = value;
  try {
    localStorage.setItem("rebecca-purple", JSON.stringify(prefs));
  } catch {
    // Private browsing: keep the preference for this visit only.
  }
}

const VIEWS = [...SORTS, { id: "map", label: "Map" }];
// "wheel" was the map's earlier name; carry the preference over.
let view = prefs.view === "wheel" ? "map" : prefs.view;
if (!VIEWS.some((v) => v.id === view)) view = "family";
let query = "";

/** The order the plates are in now, for previous and next in the dialog. */
let sequence = arrange("family").flatMap((s) => s.colours);

// --- Small helpers -------------------------------------------------------------

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};

let toastTimer;
function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 1600);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${text}`);
  } catch {
    toast("Your browser blocked the clipboard");
  }
}

function paint(node, hex) {
  node.style.setProperty("--colour", hex);
  node.style.setProperty("--on", inkFor(hex));
}

const matches = (colour) =>
  !query ||
  colour.keywords.some((k) => k.includes(query)) ||
  colour.words.some((w) => w.includes(query)) ||
  colour.hex.includes(query);

// --- Cover ribbon ----------------------------------------------------------------

function buildRibbon() {
  const ribbon = $("#ribbon");
  const caption = $("#ribbon-caption");
  const ordered = spectrum();
  ribbon.append(
    ...ordered.map((colour, i) => {
      const stripe = el("button", {
        type: "button",
        className: "stripe",
        tabIndex: -1,
        title: displayName(colour),
      });
      stripe.style.setProperty("--colour", colour.hex);
      stripe.style.setProperty("--i", i);
      stripe.dataset.id = colour.id;
      return stripe;
    }),
  );
  ribbon.addEventListener("pointerover", (event) => {
    const stripe = event.target.closest(".stripe");
    if (!stripe) return;
    const colour = findColour(stripe.dataset.id);
    caption.textContent = `${displayName(colour)} · ${colour.hex}`;
  });
  ribbon.addEventListener("pointerleave", () => {
    caption.textContent = "\u00a0";
  });
  ribbon.addEventListener("click", (event) => {
    const stripe = event.target.closest(".stripe");
    if (stripe) openDetail(findColour(stripe.dataset.id), spectrum());
  });
}

// --- Cover fan deck ---------------------------------------------------------------

// A hand-picked walk round the wheel that ends, on top, with rebeccapurple.
const FAN =
  "crimson tomato darkorange gold yellowgreen mediumseagreen lightseagreen deepskyblue royalblue slateblue orchid hotpink rebeccapurple";

function buildFan() {
  const cards = FAN.split(" ").map(findColour);
  const last = cards.length - 1;
  $("#fan").replaceChildren(
    ...cards.map((colour, i) => {
      const card = el(
        "button",
        { type: "button", className: "card" },
        el("span", { className: "card-colour" }),
        el(
          "span",
          { className: "card-label" },
          el("span", {
            className: "card-name",
            textContent: displayName(colour),
          }),
          el("span", { className: "card-hex mono", textContent: colour.hex }),
        ),
      );
      card.dataset.id = colour.id;
      card.setAttribute("aria-label", displayName(colour));
      card.style.setProperty("--colour", colour.hex);
      // Fan out clockwise from 76° to 0°: the last card, on top, stands upright.
      card.style.setProperty("--angle", `${76 - (76 * i) / last}deg`);
      card.style.setProperty("--i", i);
      return card;
    }),
    el("span", { className: "rivet" }),
  );
  $("#fan").addEventListener("click", (event) => {
    const card = event.target.closest(".card");
    if (card) openDetail(findColour(card.dataset.id), spectrum());
  });
}

// --- Plates --------------------------------------------------------------------

function plate(colour) {
  const node = el(
    "button",
    { type: "button", className: "plate" },
    el("span", { className: "plate-swatch" }),
    el(
      "span",
      { className: "plate-label" },
      el("span", { className: "plate-name", textContent: displayName(colour) }),
      el(
        "span",
        { className: "plate-codes" },
        // The keyword only adds anything when the name has more than one word.
        // Second spellings are counted, not listed; the detail view shows them.
        el("span", {
          className: "mono",
          textContent: colour.words.some((w) => w.includes(" "))
            ? colour.keywords[0]
            : "",
        }),
        el("span", { className: "mono dim", textContent: colour.hex }),
      ),
    ),
  );
  node.dataset.id = colour.id;
  node.setAttribute("aria-label", `${displayName(colour)}, ${colour.hex}`);
  paint(node, colour.hex);
  return node;
}

function sectionHeader(title, colours, index) {
  const strip = el("span", { className: "section-strip" });
  strip.append(
    ...colours.map((c) => {
      const chip = el("span");
      chip.style.setProperty("--colour", c.hex);
      return chip;
    }),
  );
  const number = String(index + 1).padStart(2, "0");
  return el(
    "header",
    { className: "section-head" },
    el("span", { className: "section-number mono", textContent: number }),
    el("h2", { className: "section-title", textContent: title }),
    el("span", {
      className: "section-count",
      textContent:
        colours.length === 1 ? "1 colour" : `${colours.length} colours`,
    }),
    strip,
  );
}

function renderPlates() {
  const plates = $("#plates");
  const sections = arrange(view === "map" ? "family" : view)
    .map((s) => ({ ...s, colours: s.colours.filter(matches) }))
    .filter((s) => s.colours.length);
  sequence = sections.flatMap((s) => s.colours);
  const single = sections.length === 1 && view !== "family";

  plates.replaceChildren(
    ...sections.map((section, i) =>
      el(
        "section",
        { className: "section" },
        single ? null : sectionHeader(section.title, section.colours, i),
        el("div", { className: "grid" }, ...section.colours.map(plate)),
      ),
    ),
  );
  plates.classList.toggle("flowing", single);

  renderTally(sequence.length);
  revealPlates();
}

const NAME_COUNT = COLOURS.reduce((sum, c) => sum + c.keywords.length, 0);

function renderTally(count) {
  $("#tally").textContent = query
    ? `${count} of ${COLOURS.length}`
    : `${NAME_COUNT} names · ${COLOURS.length} colours`;
  $("#empty").hidden = count > 0;
}

// Plates rise gently into place as they scroll into view.
const revealer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("shown");
      revealer.unobserve(entry.target);
    }
  },
  { rootMargin: "0px 0px -6% 0px" },
);
function revealPlates() {
  const plates = document.querySelectorAll(".plate");
  plates.forEach((node, i) => {
    node.style.setProperty("--delay", `${(i % 6) * 40}ms`);
    if (reducedMotion.matches) node.classList.add("shown");
    else revealer.observe(node);
  });
}

// --- Map ---------------------------------------------------------------------

// Hue names along the map's top edge, at their OKLCH hue angles.
const HUE_LABELS = [
  ["pink", 355],
  ["red", 28],
  ["orange", 60],
  ["yellow", 100],
  ["green", 142],
  ["cyan", 195],
  ["blue", 255],
  ["violet", 300],
  ["magenta", 330],
];

function renderMapAxis() {
  $("#map-axis-x").replaceChildren(
    ...HUE_LABELS.map(([name, hue]) => {
      const label = el("span", { textContent: name });
      label.style.setProperty("--x", huePosition(hue));
      return label;
    }),
    el("span", { className: "neutral-label", textContent: "neutral" }),
  );
}

function renderMap() {
  const plot = $("#map-plot");
  const visible = COLOURS.filter(matches);
  sequence = spectrum(visible);
  const neutrals = visible
    .filter((c) => mapPosition(c).neutral)
    .sort((a, b) => b.L - a.L);
  plot.replaceChildren(
    ...visible.map((colour) => {
      const pos = mapPosition(colour);
      const dot = el("button", { type: "button", className: "dot" });
      dot.dataset.id = colour.id;
      dot.title = `${displayName(colour)} · ${colour.hex}`;
      dot.setAttribute("aria-label", displayName(colour));
      paint(dot, colour.hex);
      if (pos.neutral) {
        const i = neutrals.indexOf(colour);
        dot.classList.add("neutral");
        dot.style.setProperty("--x", `calc(100% - 20px - ${(i % 2) * 26}px)`);
      } else {
        dot.style.setProperty("--x", `calc(${pos.x} * (100% - 96px) + 16px)`);
      }
      dot.style.setProperty("--y", pos.y);
      dot.style.setProperty("--size", `${14 + colour.C * 110}px`);
      dot.append(
        el("span", {
          className: "dot-label",
          textContent: displayName(colour),
        }),
      );
      return dot;
    }),
  );
  renderTally(visible.length);
}

// --- Views -----------------------------------------------------------------------

function renderViews() {
  const views = $("#views");
  views.replaceChildren(
    ...VIEWS.map((v) => {
      const button = el("button", {
        type: "button",
        textContent: v.label,
        role: "radio",
      });
      button.dataset.view = v.id;
      button.setAttribute("aria-checked", String(v.id === view));
      return button;
    }),
  );
}

function render() {
  renderViews();
  const map = view === "map";
  $("#map").hidden = !map;
  $("#plates").hidden = map;
  if (map) renderMap();
  else renderPlates();
}

$("#views").addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]");
  if (!button || button.dataset.view === view) return;
  view = button.dataset.view;
  savePref("view", view);
  // The bar is sticky, so its own offsetTop moves once it sticks; measure from
  // the bottom of the cover instead.
  const top = $(".cover").offsetHeight;
  if (scrollY > top) scrollTo({ top, behavior: "instant" });
  render();
});

$("#search").addEventListener("input", (event) => {
  query = event.target.value
    .trim()
    .toLowerCase()
    .replaceAll(/[\s#-]/g, "");
  render();
});

// --- Detail dialog -------------------------------------------------------------

const detail = $("#detail");
let current = null;
let detailSequence = sequence;

function codeButton(label, value) {
  const button = el(
    "button",
    { type: "button", className: "code", title: `Copy ${value}` },
    el("span", { className: "code-label", textContent: label }),
    el("span", { className: "code-value mono", textContent: value }),
  );
  button.dataset.copy = value;
  return button;
}

function meta(colour) {
  const parts = [colour.family.replace(/s$/, "")];
  if (colour.keywords.some((k) => HTML_COLOURS.has(k)))
    parts.push("One of HTML’s original sixteen");
  if (colour.keywords.length > 1) parts.push("Two names, one colour");
  return parts.join(" · ");
}

function showDetail(colour) {
  current = colour;
  paint(detail, colour.hex);
  document.documentElement.style.setProperty("--accent", colour.hex);
  $("#detail-name").textContent = displayName(colour);
  // Catalogue numbers follow the spectrum, like a printed swatch book.
  $("#plate-number").textContent =
    `No. ${String(spectrum().indexOf(colour) + 1).padStart(3, "0")}`;
  $("#plate-hex").textContent = colour.hex.slice(1);
  $("#detail-meta").textContent = meta(colour);
  const keyword = $("#detail-keyword");
  keyword.textContent = colour.keywords.join(" / ");
  keyword.dataset.copy = colour.keywords[0];
  $("#detail-note").textContent = colour.note ?? "";
  $("#detail-note").hidden = !colour.note;

  const c = codes(colour.hex);
  $("#detail-codes").replaceChildren(
    codeButton("Keyword", colour.keywords[0]),
    codeButton("Hex", c.hex),
    codeButton("RGB", c.rgb),
    codeButton("HSL", c.hsl),
    codeButton("OKLCH", c.oklch),
  );

  $("#detail-near").replaceChildren(
    ...neighbours(colour, 6).map((n) => {
      const button = el(
        "button",
        { type: "button", className: "near-item" },
        el("span", { className: "near-chip" }),
        el("span", { className: "near-name", textContent: displayName(n) }),
      );
      button.dataset.id = n.id;
      button.style.setProperty("--chip", n.hex);
      return button;
    }),
  );

  const index = detailSequence.indexOf(colour);
  const prev = detailSequence[wrap(index - 1, detailSequence.length)];
  const next = detailSequence[wrap(index + 1, detailSequence.length)];
  $("#detail-prev .step-name").textContent = displayName(prev);
  $("#detail-next .step-name").textContent = displayName(next);
  $("#detail-prev").dataset.id = prev.id;
  $("#detail-next").dataset.id = next.id;
  history.replaceState(null, "", `#${colour.id}`);
}

function openDetail(colour, order = sequence) {
  detailSequence = order.includes(colour) ? order : spectrum();
  showDetail(colour);
  if (!detail.open) detail.showModal();
  $("#detail-close").focus({ preventScroll: true, focusVisible: false });
}

function closeDetail() {
  if (detail.open) detail.close();
}

detail.addEventListener("close", () => {
  history.replaceState(null, "", location.pathname + location.search);
  document.documentElement.style.removeProperty("--accent");
  // Return focus to the plate that opened the dialog.
  document
    .querySelector(`.plate[data-id="${current?.id}"]`)
    ?.focus({ preventScroll: true });
});
detail.addEventListener("click", (event) => {
  if (event.target === detail) return closeDetail(); // Backdrop.
  const copyButton = event.target.closest("[data-copy]");
  if (copyButton) return copy(copyButton.dataset.copy);
  const near = event.target.closest(".near-item, .step");
  if (near) showDetail(findColour(near.dataset.id));
});
$("#detail-close").addEventListener("click", closeDetail);
$("#detail-drift").addEventListener("click", () => {
  const from = current;
  closeDetail();
  startDrift(from);
});
detail.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") $("#detail-prev").click();
  if (event.key === "ArrowRight") $("#detail-next").click();
});

document.addEventListener("click", (event) => {
  const target = event.target.closest(".plate, .dot");
  if (target) openDetail(findColour(target.dataset.id));
});

// --- Drift ---------------------------------------------------------------------

const drift = $("#drift");
let pace = PACES.find((p) => p.id === prefs.pace) ?? PACES[0];
let order = ORDERS.some((o) => o.id === prefs.order) ? prefs.order : "spectrum";
let driftList = [];
let driftIndex = 0;
let driftStart = 0;
let pausedAt = null;
let frame = 0;
/** The colour the caption names, so it only animates when that changes. */
let captioned = null;
let idleTimer;

function pills(container, options, selected, onPick) {
  container.replaceChildren(
    ...options.map((option) => {
      const button = el("button", {
        type: "button",
        role: "radio",
        textContent: option.label,
      });
      button.setAttribute("aria-checked", String(option.id === selected));
      button.addEventListener("click", () => onPick(option.id));
      return button;
    }),
  );
}

function renderDriftControls() {
  pills($("#drift-order"), ORDERS, order, (id) => {
    order = id;
    savePref("order", id);
    const from = driftList[driftIndex];
    driftList = driftOrder(order);
    driftIndex = Math.max(0, driftList.indexOf(from));
    renderDriftControls();
  });
  pills($("#drift-pace"), PACES, pace.id, (id) => {
    pace = PACES.find((p) => p.id === id);
    savePref("pace", id);
    driftStart = performance.now();
    renderDriftControls();
  });
  const paused = pausedAt !== null;
  drift.classList.toggle("paused", paused);
  $("#drift-pause").title = paused ? "Play (Space)" : "Pause (Space)";
  $("#drift-pause .visually-hidden").textContent = paused ? "Play" : "Pause";
}

function showCaption(colour) {
  if (colour === captioned) return;
  captioned = colour;
  const caption = $("#drift-caption");
  // Text colour belongs to the caption, not the mid-fade background, so it
  // changes with the name rather than flipping partway through the fade.
  caption.style.setProperty("--on", inkFor(colour.hex));
  caption.classList.remove("in");
  // Restart the caption's entrance so each colour is announced afresh.
  void caption.offsetWidth;
  $("#drift-name").textContent = displayName(colour);
  $("#drift-code").textContent = `${colour.keywords[0]} · ${colour.hex}`;
  const position = driftList.indexOf(colour) + 1;
  $("#drift-meta").textContent =
    `${String(position).padStart(3, "0")} / ${driftList.length}`;
  caption.classList.add("in");
}

function setDriftColour(hex) {
  drift.style.setProperty("--colour", hex);
  document.querySelector('meta[name="theme-color"]').content = hex;
}

function goTo(index) {
  driftIndex = wrap(index, driftList.length);
  driftStart = performance.now();
  if (pausedAt !== null) pausedAt = driftStart;
  const colour = driftList[driftIndex];
  setDriftColour(colour.hex);
  // When a fade completes, the caption already names this colour.
  showCaption(colour);
  setControlsInk(colour);
}

/** Controls follow the colour being shown, switching with the caption. */
function setControlsInk(colour) {
  drift.style.setProperty("--on", inkFor(colour.hex));
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  if (pausedAt !== null) return;
  const elapsed = now - driftStart;
  const here = driftList[driftIndex];
  const there = driftList[wrap(driftIndex + 1, driftList.length)];
  const state = driftPhase(elapsed, pace);
  const { phase, t } = state;
  $("#drift-bar").style.transform =
    `scaleX(${Math.min(1, elapsed / (pace.hold + pace.fade))})`;
  if (phase === "fade") {
    // Mix in OKLab so fades pass through clean, believable in-between colours.
    const hex = reducedMotion.matches
      ? t < 0.5
        ? here.hex
        : there.hex
      : mix(here.hex, there.hex, t);
    setDriftColour(hex);
    const named = driftList[captionIndex(driftIndex, state, driftList.length)];
    showCaption(named);
    setControlsInk(named);
  } else if (phase === "next") {
    goTo(driftIndex + 1);
  }
}

function wake() {
  drift.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => drift.classList.add("idle"), 2600);
}

function startDrift(from = null) {
  closeDetail();
  driftList = driftOrder(order);
  pausedAt = null;
  captioned = null;
  drift.hidden = false;
  document.body.classList.add("drifting");
  renderDriftControls();
  goTo(
    from
      ? driftList.indexOf(from)
      : order === "spectrum"
        ? driftList.indexOf(findColour("rebeccapurple"))
        : 0,
  );
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
  wake();
  try {
    navigator.wakeLock?.request("screen").then(
      (lock) => (drift.wakeLock = lock),
      () => {},
    );
  } catch {
    // Not supported; the screen may sleep.
  }
  $("#drift-pause").focus({ preventScroll: true, focusVisible: false });
}

function stopDrift() {
  if (drift.hidden) return;
  cancelAnimationFrame(frame);
  drift.hidden = true;
  document.body.classList.remove("drifting");
  drift.wakeLock?.release();
  drift.wakeLock = null;
  if (document.fullscreenElement) document.exitFullscreen();
  document.querySelector('meta[name="theme-color"]').content = "#663399";
}

function togglePause() {
  if (pausedAt === null) pausedAt = performance.now();
  else {
    driftStart += performance.now() - pausedAt;
    pausedAt = null;
  }
  renderDriftControls();
}

function step(delta) {
  goTo(driftIndex + delta);
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-drift]")) startDrift();
});
$("#drift-exit").addEventListener("click", stopDrift);
$("#drift-pause").addEventListener("click", togglePause);
$("#drift-prev").addEventListener("click", () => step(-1));
$("#drift-next").addEventListener("click", () => step(1));
$("#drift-fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else drift.requestFullscreen?.().catch(() => {});
});
drift.addEventListener("pointermove", wake);
drift.addEventListener("pointerdown", wake);
document.addEventListener("visibilitychange", () => {
  // The wake lock is released when the tab is hidden; take it again on return.
  if (!drift.hidden && document.visibilityState === "visible") {
    navigator.wakeLock?.request("screen").then(
      (lock) => (drift.wakeLock = lock),
      () => {},
    );
  }
});

document.addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea")) return;
  if (!drift.hidden) {
    wake();
    if (event.key === "Escape") stopDrift();
    else if (event.key === " " && !event.target.closest("button")) {
      event.preventDefault();
      togglePause();
    } else if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else if (event.key.toLowerCase() === "f") $("#drift-fullscreen").click();
    return;
  }
  if (detail.open || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key.toLowerCase() === "d") startDrift();
  if (event.key === "/") {
    event.preventDefault();
    $("#search").focus();
  }
});

// --- Start -----------------------------------------------------------------------

buildFan();
buildRibbon();
renderMapAxis();
render();

function openFromHash() {
  const linked = findColour(decodeURIComponent(location.hash.slice(1)));
  if (linked && linked !== (detail.open ? current : null)) openDetail(linked);
}
window.addEventListener("hashchange", openFromHash);
openFromHash();
