// Design note: a coach points at the real controls; it never intercepts a
// gesture. Keep the DOM and camera work here, separate from lesson decisions.
import { isoToScreen } from "../render/camera.mjs";
import { toIso } from "../render/iso.mjs";
import { getEntity } from "../sim/world.mjs";
import { lesson } from "./tutorial.mjs";

export function createGuide(world, player, cam, enabled, closeHelp) {
  const learn = document.querySelector("#learn");
  const toggle = document.querySelector("#guide-toggle");
  const card = document.querySelector("#lesson");
  const title = card.querySelector("strong");
  const detail = card.querySelector("span");
  const ring = document.querySelector("#target");
  let source = null;
  let previous = "";
  let outlined = null;

  function setEnabled(value) {
    enabled = value;
    previous = "";
    source = null;
    card.hidden = !enabled;
    toggle.textContent = enabled ? "Hide tutorial" : "Learn to play";
    outlined?.classList.remove("guided");
    outlined = null;
    ring.hidden = true;
  }
  setEnabled(enabled);
  learn.onclick = () => setEnabled(true);
  toggle.onclick = () => {
    closeHelp();
    setEnabled(!enabled);
  };
  card.querySelector("button").onclick = () => setEnabled(false);

  // Follow the source while panning or zooming. Off-screen, fall back to
  // the finder shortcut rather than asking for a tap on an invisible ring.
  function locate() {
    if (!source) return null;
    if (source.id && !getEntity(world, source.id)?.amount) {
      source = null;
      return null;
    }
    const { x, y } = toIso(source.x, source.y);
    const point = isoToScreen(cam, x, y);
    if (
      point.x < 24 ||
      point.y < Math.min(130, cam.height / 2) ||
      point.x > cam.width - 24 ||
      point.y > cam.height - 100
    )
      return null;
    ring.style.transform = `translate(${point.x}px,${point.y}px)`;
    return source.key;
  }

  function update(selection, placing, touch) {
    learn.hidden =
      enabled ||
      world.tick > 0 ||
      !!placing ||
      !!selection.units.length ||
      selection.building !== null;
    if (!enabled) return;
    const found = locate();
    const signature = [
      world.tick,
      selection.building,
      selection.units.length,
      placing?.kind,
      placing?.shown,
      placing?.ok,
      touch,
      found,
    ].join(":");
    if (previous === signature) return;
    previous = signature;
    const tip = lesson(world, player, selection, { touch, placing, found });
    if (title.textContent !== tip.title) title.textContent = tip.title;
    if (detail.textContent !== tip.text) detail.textContent = tip.text;
    ring.hidden = !tip.showSource;
    const next = tip.highlight ? document.querySelector(tip.highlight) : null;
    if (outlined !== next) {
      outlined?.classList.remove("guided");
      outlined = next;
      outlined?.classList.add("guided");
    }
  }
  return {
    update,
    pointTo(key, point) {
      if (enabled) source = { key, id: point.id, x: point.x, y: point.y };
    },
  };
}
