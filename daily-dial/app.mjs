// Wires the dials, settings sheet, undo toast and the midnight rollover.

import { createDialView } from "./dial-view.mjs";
import { createSettings } from "./settings.mjs";
import { load, save, watch } from "./store.mjs";
import {
  addReps,
  countFor,
  dayDate,
  dayKey,
  getDial,
  msUntilMidnight,
  setCount,
  updateDial,
} from "./tally.mjs";

let state = load();
let today = dayKey();

const dateFormat = new Intl.DateTimeFormat("en-AU", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function commit(next) {
  state = next;
  save(state);
  renderAll();
}

// ---- Dials ----------------------------------------------------------------

const dialsEl = document.getElementById("dials");
const views = state.dials.map((dial) =>
  createDialView({
    id: dial.id,
    getState: () => state,
    getDay: () => today,
    onSave(id, delta) {
      const before = state;
      commit(addReps(state, id, today, delta));
      const { name } = getDial(state, id);
      const sign = delta > 0 ? "+" : "−";
      showToast(`${sign}${Math.abs(delta)} ${name.toLowerCase()}`, () =>
        commit(before),
      );
      document.body.classList.add("used");
    },
    onDraftChange(activeId) {
      if (activeId) {
        for (const view of views) if (view.id !== activeId) view.cancel();
      }
      draftingId = activeId;
      for (const view of views) {
        view.element.classList.toggle(
          "dimmed",
          Boolean(activeId) && view.id !== activeId,
        );
      }
    },
  }),
);
let draftingId = null;
const activeView = () => views.find((view) => view.id === draftingId);
dialsEl.append(...views.map((v) => v.element));

// Tap anywhere outside the drafting dial to cancel, like the original.
document.addEventListener("pointerdown", (event) => {
  if (!draftingId) return;
  const view = activeView();
  if (view && !view.contains(event.target)) view.cancel();
});

// ---- Settings -------------------------------------------------------------

const settings = createSettings({
  getState: () => state,
  getDay: () => today,
  onChange(id, patch) {
    commit(updateDial(state, id, patch));
  },
  onResetToday(id) {
    const before = state;
    const lost = countFor(state, id, today);
    if (!lost) return;
    commit(setCount(state, id, today, 0));
    showToast(`Reset ${getDial(state, id).name.toLowerCase()}`, () =>
      commit(before),
    );
  },
});
document
  .getElementById("settings-btn")
  .addEventListener("click", () => settings.open());

// ---- Undo toast -----------------------------------------------------------

const toast = document.getElementById("toast");
const toastText = document.getElementById("toast-text");
let undo = null;
let toastTimer = 0;

function showToast(message, onUndo) {
  undo = onUndo;
  toastText.textContent = message;
  toast.hidden = false;
  toast.classList.remove("leaving");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}

function hideToast() {
  undo = null;
  toast.classList.add("leaving");
  toastTimer = setTimeout(() => (toast.hidden = true), 250);
}

document.getElementById("toast-undo").addEventListener("click", () => {
  undo?.();
  clearTimeout(toastTimer);
  hideToast();
});

// ---- Day rollover ---------------------------------------------------------

function renderAll() {
  document.getElementById("date").textContent = dateFormat.format(
    dayDate(today),
  );
  for (const view of views) view.render();
  settings.render();
}

function checkDay() {
  const now = dayKey();
  if (now === today) return;
  today = now;
  for (const view of views) view.cancel();
  renderAll();
}

function scheduleMidnight() {
  setTimeout(() => {
    checkDay();
    scheduleMidnight();
  }, msUntilMidnight() + 500);
}

// Timers sleep with the phone, so check whenever the app comes back too.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkDay();
});
addEventListener("pageshow", checkDay);
scheduleMidnight();

watch((next) => {
  state = next;
  renderAll();
});

if (Object.keys(state.days).length) document.body.classList.add("used");
renderAll();

// ---- Offline ----------------------------------------------------------------

if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("../sw.js", { scope: "../" })
    .catch(() => {});
}
