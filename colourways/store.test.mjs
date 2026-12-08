import assert from "node:assert/strict";
import test from "node:test";
import { createHistory } from "./history.mjs";
import {
  decodeHash,
  encodeHash,
  exportPalette,
  paletteCss,
  paletteText,
} from "./share.mjs";
import { createStore, memoryStorage } from "./store.mjs";

const palette = ["#931f1d", "#937b63", "#8a9b68", "#b6c197", "#d5ddbc"];

test("saves, de-duplicates, renames and removes palettes", () => {
  const store = createStore(memoryStorage());
  const entry = store.save(palette, "Sage");
  assert.equal(store.save(palette).id, entry.id);
  assert.equal(store.list().length, 1);
  assert.ok(store.isSaved(palette));
  store.rename(entry.id, "Moss");
  assert.equal(store.list()[0].name, "Moss");
  store.remove(entry.id);
  assert.deepEqual(store.list(), []);
});

test("survives corrupt storage", () => {
  const storage = memoryStorage();
  storage.setItem("colourways:saved", "{not json");
  storage.setItem("colourways:prefs", "42");
  const store = createStore(storage);
  assert.deepEqual(store.list(), []);
  assert.deepEqual(store.prefs(), {});
});

test("keeps working when storage throws", () => {
  const broken = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("quota");
    },
  };
  const store = createStore(broken);
  assert.doesNotThrow(() => store.save(palette));
  assert.deepEqual(store.list(), []);
});

test("exports and imports saved palettes", () => {
  const a = createStore(memoryStorage());
  a.save(palette, "Sage");
  const b = createStore(memoryStorage());
  assert.equal(b.importJson(a.exportJson()), 1);
  assert.equal(b.importJson(a.exportJson()), 0);
  assert.equal(
    b.importJson(JSON.stringify([["#000000", "#ffffff"], ["nope"]])),
    1,
  );
  assert.equal(b.list().length, 2);
  assert.throws(() => b.importJson("{}"), TypeError);
});

test("stores preferences", () => {
  const store = createStore(memoryStorage());
  store.setPref("format", "hsl");
  assert.equal(store.prefs().format, "hsl");
});

test("encodes palettes and locks in the URL hash", () => {
  const hash = encodeHash(palette, [false, true]);
  assert.equal(hash, "#931f1d-937b63!-8a9b68-b6c197-d5ddbc");
  assert.deepEqual(decodeHash(hash), {
    colours: palette,
    locks: [false, true, false, false, false],
  });
  assert.equal(decodeHash("#nope"), null);
  assert.equal(decodeHash("#abc-def"), null); // Short hex is ambiguous in URLs.
  assert.equal(decodeHash(""), null);
});

test("formats exports", () => {
  assert.equal(
    paletteText(palette.slice(0, 2), "rgb"),
    "rgb(147 31 29)\nrgb(147 123 99)",
  );
  assert.match(paletteCss(palette), /--colour-5: #d5ddbc;/);
  assert.deepEqual(JSON.parse(exportPalette("json", palette)), palette);
  assert.match(exportPalette("svg", palette), /<rect[^>]+fill="#d5ddbc"/);
});

test("undo and redo", () => {
  const history = createHistory(1);
  history.push(2);
  history.push(3);
  assert.equal(history.undo(), 2);
  assert.equal(history.undo(), 1);
  assert.equal(history.undo(), 1);
  assert.equal(history.redo(), 2);
  history.push(4);
  assert.equal(history.canRedo, false);
  history.replace(5);
  assert.equal(history.undo(), 2);
});
