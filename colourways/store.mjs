// Saved palettes and preferences in localStorage. The storage object is
// injected so Node tests can pass a Map-backed stand-in.

import { normaliseHex } from "./colour.mjs";
import { MAX_COLOURS, MIN_COLOURS } from "./harmony.mjs";

const SAVED_KEY = "colourways:saved";
const PREFS_KEY = "colourways:prefs";

/** A palette is a list of 2–10 valid hex colours. */
export function isPalette(value) {
  return (
    Array.isArray(value) &&
    value.length >= MIN_COLOURS &&
    value.length <= MAX_COLOURS &&
    value.every((c) => normaliseHex(c) !== null)
  );
}

const sameColours = (a, b) =>
  a.length === b.length && a.every((c, i) => c === b[i]);

function read(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // Private browsing or quota; keep working in memory.
  }
}

/** Keeps only well-formed entries, so a hand-edited or old store can't break the app. */
function clean(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((e) => e && isPalette(e.colours))
    .map((e) => ({
      id: String(e.id ?? crypto.randomUUID()),
      name: typeof e.name === "string" ? e.name.slice(0, 80) : "",
      colours: e.colours.map(normaliseHex),
      savedAt:
        typeof e.savedAt === "string" ? e.savedAt : new Date().toISOString(),
    }));
}

export function createStore(storage) {
  return {
    /** Saved palettes, newest first. */
    list() {
      return clean(read(storage, SAVED_KEY, []));
    },

    isSaved(colours) {
      return this.list().some((e) => sameColours(e.colours, colours));
    },

    /** Saves a palette unless the same colours are already saved. */
    save(colours, name = "") {
      const entries = this.list();
      const existing = entries.find((e) => sameColours(e.colours, colours));
      if (existing) return existing;
      const entry = {
        id: crypto.randomUUID(),
        name,
        colours: [...colours],
        savedAt: new Date().toISOString(),
      };
      write(storage, SAVED_KEY, [entry, ...entries]);
      return entry;
    },

    remove(id) {
      write(
        storage,
        SAVED_KEY,
        this.list().filter((e) => e.id !== id),
      );
    },

    removeColours(colours) {
      write(
        storage,
        SAVED_KEY,
        this.list().filter((e) => !sameColours(e.colours, colours)),
      );
    },

    rename(id, name) {
      write(
        storage,
        SAVED_KEY,
        this.list().map((e) =>
          e.id === id ? { ...e, name: name.slice(0, 80) } : e,
        ),
      );
    },

    /** All saved palettes as a JSON document for backup. */
    exportJson() {
      return JSON.stringify(
        { app: "colourways", version: 1, palettes: this.list() },
        null,
        2,
      );
    },

    /**
     * Merges palettes from exportJson output (or a bare array of palettes or
     * of hex lists). Returns how many new palettes were added.
     */
    importJson(text) {
      const data = JSON.parse(text);
      const raw = Array.isArray(data) ? data : data?.palettes;
      if (!Array.isArray(raw))
        throw new TypeError("No palettes found in that file.");
      const incoming = clean(
        raw.map((e) => (Array.isArray(e) ? { colours: e } : e)),
      );
      const entries = this.list();
      const added = incoming.filter(
        (e) =>
          !entries.some((existing) => sameColours(existing.colours, e.colours)),
      );
      write(storage, SAVED_KEY, [...added, ...entries]);
      return added.length;
    },

    prefs() {
      const prefs = read(storage, PREFS_KEY, {});
      return prefs && typeof prefs === "object" ? prefs : {};
    },

    setPref(key, value) {
      write(storage, PREFS_KEY, { ...this.prefs(), [key]: value });
    },
  };
}

/** A Storage-like object backed by a Map, for tests and when storage is unavailable. */
export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}
