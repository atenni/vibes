// Wheel events: trackpad scrolling, trackpad pinching and mouse wheels.
//
// Design note: browsers report all three as the same `wheel` event, so the
// game has to decide what each one means. We follow the convention of
// macOS apps, Apple Maps and design tools such as Figma, because it's the
// only one that works well on a trackpad:
//
// | Input                                  | Means                       |
// | -------------------------------------- | --------------------------- |
// | two-finger scroll (any direction)      | pan the map                 |
// | pinch                                  | zoom at the pointer         |
// | mouse wheel                            | pan up and down             |
// | Shift + mouse wheel                    | pan sideways                |
// | ⌘ or Ctrl + scroll or mouse wheel      | zoom at the pointer         |
//
// Chrome and Firefox report a trackpad pinch as a wheel event with
// `ctrlKey` set, which is why Ctrl + scroll zooms. Safari reports pinches as
// separate `gesture*` events, which app.mjs handles.
//
// We deliberately don't try to guess "mouse or trackpad?" from the size of
// the deltas. The guess is unreliable across browsers, and controls that
// change meaning unpredictably are worse than ones that need a modifier.

/** Pixels per "line" when a wheel reports in lines (Firefox mouse wheels). */
const LINE_PX = 16;
/** Pixels of wheel movement for an e-fold zoom; smaller is faster. */
const ZOOM_PX = 100;
/** Biggest zoom step per event, so one mouse-wheel notch isn't a leap. */
const MAX_STEP = 25;

/**
 * @param {{ deltaX: number, deltaY: number, deltaMode: number, ctrlKey: boolean, metaKey: boolean, shiftKey?: boolean }} e
 * @param {number} pageHeight  For events that report in pages.
 * @returns {{ type: "pan", dx: number, dy: number } | { type: "zoom", factor: number }}
 */
export function interpretWheel(e, pageHeight) {
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pageHeight : 1;
  const dx = e.deltaX * unit;
  const dy = e.deltaY * unit;
  if (e.ctrlKey || e.metaKey) {
    const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, dy));
    return { type: "zoom", factor: Math.exp(-step / ZOOM_PX) };
  }
  // Shift turns a vertical-only mouse wheel sideways. (macOS already does
  // this itself, in which case deltaX is set and we leave it alone.)
  if (e.shiftKey && dx === 0) return { type: "pan", dx: -dy, dy: 0 };
  // Scrolling moves the view, so the map moves the opposite way, the same
  // as scrolling a web page.
  return { type: "pan", dx: -dx, dy: -dy };
}
