// A fingerprint of the world, for spotting desyncs.
//
// Design note: in lockstep multiplayer each machine runs its own copy of the
// simulation. If they ever disagree, even by one sub-tile, the games have
// silently diverged. Peers periodically exchange a hash of their world and
// compare: a mismatch is a "desync", and the tick it first appears narrows
// down the bug. Replays use the same trick: store the final hash and check
// that replaying the commands reproduces it.
//
// We hash a canonical serialisation (object keys sorted) with 32-bit FNV-1a.
// It's not cryptographic and doesn't need to be; it only needs to change when
// the state changes.

/** Serialises plain data with object keys in sorted order. */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isInteger(value)) {
      // Floats are a determinism hazard (see sim/fixed.mjs). Fail loudly so
      // one never sneaks into the world unnoticed.
      throw new TypeError(`Non-integer number in world state: ${value}`);
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

/** 32-bit FNV-1a of a string, as 8 hex digits. */
export function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** @param {import("./world.mjs").World} world */
export function hashWorld(world) {
  return fnv1a(canonicalJson(world));
}
