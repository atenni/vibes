// Pure state for Daily Dial: dial settings plus a per-day log of reps.
// Nothing here touches the DOM or storage, so Node can test it directly.
//
// Rather than wiping counts at midnight, every count is filed under its local
// calendar day. "Today" is just a key, which gives history and streaks for free.

/** @typedef {{ id: string, emoji: string, name: string, target: number, perTurn: number }} Dial */
/** @typedef {{ v: 1, dials: Dial[], days: Record<string, Record<string, number>> }} State */

export const PER_TURN_OPTIONS = [5, 10, 20, 25, 50];
export const MAX_TARGET = 9999;
export const MAX_COUNT = 99999;
export const KEEP_DAYS = 400;

/** @returns {Dial[]} */
export function defaultDials() {
  return [
    { id: "a", emoji: "💪", name: "Push-ups", target: 100, perTurn: 20 },
    { id: "b", emoji: "🦵", name: "Squats", target: 100, perTurn: 20 },
  ];
}

/** @returns {State} */
export function defaultState() {
  return { v: 1, dials: defaultDials(), days: {} };
}

const pad = (n) => String(n).padStart(2, "0");

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parse a day key to local noon, which is safe from daylight saving shifts. */
export function dayDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** The day `offset` days after `key` (negative for earlier). */
export function shiftDay(key, offset) {
  const date = dayDate(key);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

/** Milliseconds from `now` until the next local midnight. */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function int(value, fallback, min, max) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** First user-perceived character, so "👍🏽" or "🏋️‍♀️" stays whole. */
export function firstGrapheme(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return "";
  const [first] = new Intl.Segmenter(undefined, { granularity: "grapheme" })
    .segment(trimmed)
    [Symbol.iterator]();
  return first?.segment ?? "";
}

/** @param {unknown} raw @param {Dial} fallback @returns {Dial} */
function normaliseDial(raw, fallback) {
  const dial = /** @type {Record<string, unknown>} */ (
    raw && typeof raw === "object" ? raw : {}
  );
  const perTurn = Number(dial.perTurn);
  return {
    id: fallback.id,
    emoji: firstGrapheme(dial.emoji) || fallback.emoji,
    name:
      typeof dial.name === "string" && dial.name.trim()
        ? dial.name.trim().slice(0, 40)
        : fallback.name,
    target: int(dial.target, fallback.target, 1, MAX_TARGET),
    perTurn: PER_TURN_OPTIONS.includes(perTurn) ? perTurn : fallback.perTurn,
  };
}

/** Coerce anything (old versions, hand edits, junk) into a valid State. */
export function normalise(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const rawDials = Array.isArray(input.dials) ? input.dials : [];
  const dials = defaultDials().map((fallback) =>
    normaliseDial(
      rawDials.find((d) => d?.id === fallback.id),
      fallback,
    ),
  );
  const ids = new Set(dials.map((d) => d.id));
  /** @type {State["days"]} */
  const days = {};
  if (input.days && typeof input.days === "object") {
    for (const [day, counts] of Object.entries(input.days)) {
      if (!DAY_PATTERN.test(day) || !counts || typeof counts !== "object") {
        continue;
      }
      for (const [id, value] of Object.entries(counts)) {
        const n = int(value, 0, 0, MAX_COUNT);
        if (ids.has(id) && n > 0) (days[day] ??= {})[id] = n;
      }
    }
  }
  return { v: 1, dials, days };
}

/** @param {State} state */
export function getDial(state, id) {
  return state.dials.find((d) => d.id === id);
}

/** @param {State} state */
export function countFor(state, id, day) {
  return state.days[day]?.[id] ?? 0;
}

/** Set a day's count, never below zero. Returns a new State. */
export function setCount(state, id, day, value) {
  const n = int(value, 0, 0, MAX_COUNT);
  const counts = { ...state.days[day] };
  if (n > 0) counts[id] = n;
  else delete counts[id];
  const days = { ...state.days };
  if (Object.keys(counts).length) days[day] = counts;
  else delete days[day];
  return { ...state, days };
}

/** Add (or with a negative delta, remove) reps. Returns a new State. */
export function addReps(state, id, day, delta) {
  return setCount(state, id, day, countFor(state, id, day) + delta);
}

/** Update one dial's settings, validating each field. Returns a new State. */
export function updateDial(state, id, patch) {
  return {
    ...state,
    dials: state.dials.map((dial) =>
      dial.id === id ? normaliseDial({ ...dial, ...patch }, dial) : dial,
    ),
  };
}

/**
 * The last `length` days ending with `today`, oldest first.
 * `ratio` is progress toward the dial's current target, capped at 1.
 */
export function recentDays(state, id, today, length = 7) {
  const target = getDial(state, id)?.target ?? 1;
  return Array.from({ length }, (_, i) => {
    const day = shiftDay(today, i - length + 1);
    const count = countFor(state, id, day);
    return {
      day,
      count,
      ratio: Math.min(1, count / target),
      met: count >= target,
      today: day === today,
    };
  });
}

/**
 * Consecutive days meeting the current target. Today counts once it is met,
 * but an unfinished today doesn't break a streak that ran until yesterday.
 */
export function streak(state, id, today) {
  const target = getDial(state, id)?.target ?? 1;
  let day = countFor(state, id, today) >= target ? today : shiftDay(today, -1);
  let length = 0;
  while (countFor(state, id, day) >= target) {
    length += 1;
    day = shiftDay(day, -1);
  }
  return length;
}

/** Drop days older than `keep` days before today. Returns a new State. */
export function prune(state, today, keep = KEEP_DAYS) {
  const oldest = shiftDay(today, -keep);
  const days = Object.fromEntries(
    Object.entries(state.days).filter(([day]) => day >= oldest),
  );
  return { ...state, days };
}

/**
 * How to draw the progress ring, as fractions of one turn (0–1).
 * `solid` is the committed part that survives the draft; `ghost` is the
 * stretch the draft would add (or, when `removing`, take away).
 */
export function ringSegments(total, draft, target) {
  const clamp = (n) => Math.min(1, Math.max(0, n / target));
  const now = clamp(total);
  const next = clamp(total + draft);
  return {
    solid: Math.min(now, next),
    ghost: [Math.min(now, next), Math.max(now, next)],
    removing: draft < 0,
  };
}
