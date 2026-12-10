// localStorage persistence. Fails quietly (private mode, quota) so the dial
// still works for the session.

import { dayKey, normalise, prune } from "./tally.mjs";

const KEY = "daily-dial:v1";

export function load() {
  try {
    return normalise(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return normalise(null);
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prune(state, dayKey())));
  } catch {
    // Storage unavailable: keep going in memory.
  }
}

/** Call `onChange` with fresh state when another tab saves. */
export function watch(onChange) {
  addEventListener("storage", (event) => {
    if (event.key === KEY) onChange(load());
  });
}
