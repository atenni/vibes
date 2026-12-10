// One dial card: the turnable bezel, progress ring, draft/save flow and the
// week strip. Talks to the app through callbacks; holds only draft state.

import {
  angleAt,
  radialPosition,
  repsFor,
  shortestTurn,
  turn,
} from "./dial-math.mjs";
import {
  MAX_COUNT,
  countFor,
  dayDate,
  getDial,
  recentDays,
  ringSegments,
  streak,
} from "./tally.mjs";

const SVG = "http://www.w3.org/2000/svg";
const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "narrow" });
const longDay = new Intl.DateTimeFormat("en-AU", {
  weekday: "long",
  day: "numeric",
  month: "short",
});
const canVibrate = typeof navigator.vibrate === "function";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * @param {object} options
 * @param {string} options.id
 * @param {() => import("./tally.mjs").State} options.getState
 * @param {() => string} options.getDay
 * @param {(id: string, delta: number) => void} options.onSave
 * @param {(id: string | null) => void} options.onDraftChange
 */
export function createDialView({
  id,
  getState,
  getDay,
  onSave,
  onDraftChange,
}) {
  const template = /** @type {HTMLTemplateElement} */ (
    document.getElementById("dial-template")
  );
  const card = /** @type {HTMLElement} */ (
    template.content.firstElementChild.cloneNode(true)
  );
  card.dataset.dial = id;
  const $ = (selector) => card.querySelector(selector);
  const dial = $(".dial");
  const bezel = $(".bezel");
  const ticks = $(".ticks");
  const solid = $(".ring-solid");
  const ghost = $(".ring-ghost");
  const burst = $(".burst");
  const week = $(".week");

  let draft = 0;
  let rotation = 0; // degrees turned in this draft
  let spin = 0; // visual angle of the bezel, accumulates across drafts
  let spinBase = 0; // bezel angle when the draft began
  let drag = null; // { pointerId, lastAngle }
  let tickCount = 0;

  const dialSettings = () => getDial(getState(), id);
  const saved = () => countFor(getState(), id, getDay());
  const drafting = () => dial.dataset.state === "drafting";

  // ---- Rendering ----------------------------------------------------------

  function buildTicks(perTurn) {
    if (tickCount === perTurn) return;
    tickCount = perTurn;
    ticks.replaceChildren();
    for (let i = 0; i < perTurn; i += 1) {
      const line = document.createElementNS(SVG, "line");
      line.setAttribute("x1", "100");
      line.setAttribute("x2", "100");
      line.setAttribute("y1", i === 0 ? "3" : "5");
      line.setAttribute("y2", "13");
      line.setAttribute("transform", `rotate(${(360 / perTurn) * i} 100 100)`);
      ticks.append(line);
    }
  }

  function setSpin(angle, animate) {
    spin = angle;
    bezel.classList.toggle("settling", animate && !reduceMotion.matches);
    bezel.style.transform = `rotate(${spin}deg)`;
  }

  function setArc(el, from, to) {
    const length = Math.max(0, to - from) * 1000;
    el.style.strokeDasharray = `${length} 1000`;
    el.style.strokeDashoffset = String(-from * 1000);
    el.style.opacity = length > 0.5 ? "" : "0";
  }

  function render() {
    const settings = dialSettings();
    const count = saved();
    const total = count + draft;
    const day = getDay();
    buildTicks(settings.perTurn);

    $(".name").textContent = settings.name;
    $(".emoji").textContent = settings.emoji;
    $(".count").textContent = String(count);
    $(".target").textContent = String(settings.target);
    $(".delta").textContent = draft > 0 ? `+${draft}` : String(draft);
    $(".preview").textContent = `${total} / ${settings.target}`;
    dial.dataset.met = String(count >= settings.target);
    dial.dataset.direction = draft < 0 ? "down" : "up";

    const ring = ringSegments(count, draft, settings.target);
    setArc(solid, 0, ring.solid);
    setArc(ghost, ring.ghost[0], ring.ghost[1]);
    ghost.classList.toggle("removing", ring.removing);

    const days = streak(getState(), id, day);
    const streakEl = $(".streak");
    streakEl.hidden = days < 2;
    streakEl.textContent = `${days}-day streak`;

    dial.setAttribute("aria-label", settings.name);
    dial.setAttribute("aria-valuenow", String(total));
    dial.setAttribute("aria-valuemax", String(MAX_COUNT));
    dial.setAttribute(
      "aria-valuetext",
      `${total} of ${settings.target}` +
        (draft ? `, ${draft > 0 ? "+" : ""}${draft} not saved` : ""),
    );

    renderWeek(day);
  }

  function renderWeek(day) {
    const items = recentDays(getState(), id, day).map((entry) => {
      const li = document.createElement("li");
      li.classList.toggle("today", entry.today);
      li.classList.toggle("met", entry.met);
      li.style.setProperty("--fill", String(entry.ratio));
      const date = dayDate(entry.day);
      li.title = `${longDay.format(date)}: ${entry.count}`;
      const bar = document.createElement("span");
      bar.className = "bar";
      const label = document.createElement("span");
      label.className = "day";
      label.textContent = weekday.format(date);
      li.append(bar, label);
      return li;
    });
    week.replaceChildren(...items);
  }

  // ---- Draft flow ---------------------------------------------------------

  function setDraft(next) {
    const clamped = Math.max(-saved(), Math.min(MAX_COUNT - saved(), next));
    if (clamped === draft) return;
    draft = clamped;
    if (canVibrate) navigator.vibrate(6);
    render();
  }

  function begin() {
    if (drafting()) return;
    dial.dataset.state = "drafting";
    draft = 0;
    rotation = 0;
    spinBase = spin;
    onDraftChange(id);
    render();
  }

  function finish() {
    dial.dataset.state = "idle";
    draft = 0;
    rotation = 0;
    drag = null;
    setSpin(Math.round(spin / 360) * 360, true);
    onDraftChange(null);
    render();
  }

  function cancel() {
    if (drafting()) finish();
  }

  function save() {
    if (!drafting()) return;
    const delta = draft;
    const settings = dialSettings();
    const before = saved();
    finish();
    if (delta === 0) return;
    onSave(id, delta);
    if (before < settings.target && before + delta >= settings.target) {
      celebrate();
    }
  }

  function celebrate() {
    if (canVibrate) navigator.vibrate([30, 60, 30, 60, 80]);
    dial.classList.remove("celebrate");
    void dial.offsetWidth; // restart the animation
    dial.classList.add("celebrate");
    if (reduceMotion.matches) return;
    const pieces = Array.from({ length: 18 }, (_, i) => {
      const piece = document.createElement("i");
      const angle = (360 / 18) * i + Math.random() * 12;
      piece.style.setProperty("--a", `${angle}deg`);
      piece.style.setProperty("--d", String(0.5 + Math.random() * 0.14));
      piece.style.setProperty("--delay", `${Math.random() * 80}ms`);
      return piece;
    });
    burst.replaceChildren(...pieces);
  }

  // ---- Pointer input -----------------------------------------------------

  function centre() {
    const rect = dial.getBoundingClientRect();
    return {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      radius: rect.width / 2,
    };
  }

  dial.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("button")) return;
    const { cx, cy } = centre();
    begin();
    drag = {
      pointerId: event.pointerId,
      lastAngle: angleAt(cx, cy, event.clientX, event.clientY),
    };
    dial.setPointerCapture(event.pointerId);
    bezel.classList.remove("settling");
    dial.classList.add("grabbed");
  });

  dial.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { cx, cy, radius } = centre();
    const angle = angleAt(cx, cy, event.clientX, event.clientY);
    // Near the centre a tiny movement is a huge angle; ignore it there.
    if (radialPosition(cx, cy, radius, event.clientX, event.clientY) < 0.22) {
      drag.lastAngle = angle;
      return;
    }
    const { perTurn } = dialSettings();
    const delta = shortestTurn(drag.lastAngle, angle);
    drag.lastAngle = angle;
    const next = turn(rotation, delta, perTurn, saved(), MAX_COUNT - saved());
    setSpin(spin + (next - rotation), false);
    rotation = next;
    setDraft(repsFor(rotation, perTurn));
  });

  const release = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    dial.classList.remove("grabbed");
  };
  dial.addEventListener("pointerup", release);
  dial.addEventListener("pointercancel", release);

  $(".save").addEventListener("click", save);
  $(".cancel").addEventListener("click", cancel);

  // ---- Keyboard ----------------------------------------------------------

  dial.addEventListener("keydown", (event) => {
    const steps = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 10,
      PageDown: -10,
    };
    if (event.key in steps) {
      event.preventDefault();
      begin();
      const { perTurn } = dialSettings();
      const next = Math.max(-saved(), draft + steps[event.key]);
      rotation = next * (360 / perTurn);
      setSpin(spinBase + rotation, true);
      setDraft(next);
    } else if (event.key === "Enter" && drafting()) {
      event.preventDefault();
      save();
    } else if (event.key === "Escape" && drafting()) {
      event.preventDefault();
      cancel();
    }
  });

  render();
  return {
    id,
    element: card,
    render,
    cancel,
    contains: (n) => card.contains(n),
  };
}
