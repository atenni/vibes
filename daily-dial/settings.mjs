// The settings bottom sheet: emoji, name, target and reps-per-turn for each
// dial, plus "reset today". A native <dialog> handles focus and Escape.

import { PER_TURN_OPTIONS, countFor, firstGrapheme } from "./tally.mjs";

/**
 * @param {object} options
 * @param {() => import("./tally.mjs").State} options.getState
 * @param {() => string} options.getDay
 * @param {(id: string, patch: object) => void} options.onChange
 * @param {(id: string) => void} options.onResetToday
 */
export function createSettings({ getState, getDay, onChange, onResetToday }) {
  const dialog = /** @type {HTMLDialogElement} */ (
    document.getElementById("settings")
  );
  const list = document.getElementById("settings-dials");
  const template = /** @type {HTMLTemplateElement} */ (
    document.getElementById("settings-template")
  );

  const rows = getState().dials.map((dial) => {
    const row = /** @type {HTMLElement} */ (
      template.content.firstElementChild.cloneNode(true)
    );
    row.dataset.dial = dial.id;
    const field = (name) => row.querySelector(`[name="${name}"]`);
    const emoji = field("emoji");
    const name = field("name");
    const target = field("target");
    const segmented = row.querySelector(".segmented");
    const reset = row.querySelector(".reset");

    for (const value of PER_TURN_OPTIONS) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `per-turn-${dial.id}`;
      input.value = String(value);
      input.addEventListener("change", () =>
        onChange(dial.id, { perTurn: value }),
      );
      const text = document.createElement("span");
      text.textContent = String(value);
      label.append(input, text);
      segmented.append(label);
    }

    emoji.addEventListener("input", () => {
      // Keep only the newest emoji typed, so replacing doesn't need a delete.
      const chars = [
        ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
          emoji.value.trim(),
        ),
      ];
      const latest = chars.at(-1)?.segment ?? "";
      if (latest) {
        emoji.value = latest;
        onChange(dial.id, { emoji: firstGrapheme(latest) });
      }
    });
    emoji.addEventListener("focus", () => emoji.select());
    emoji.addEventListener("blur", render);

    name.addEventListener("input", () => {
      if (name.value.trim()) onChange(dial.id, { name: name.value });
    });
    name.addEventListener("blur", render);

    target.addEventListener("change", () => {
      onChange(dial.id, { target: target.value });
      render();
    });

    reset.addEventListener("click", () => onResetToday(dial.id));

    list.append(row);
    return { id: dial.id, row, emoji, name, target, reset };
  });

  function render() {
    const state = getState();
    for (const { id, row, emoji, name, target, reset } of rows) {
      const dial = state.dials.find((d) => d.id === id);
      const active = document.activeElement;
      row.querySelector("legend").textContent = dial.name;
      if (active !== emoji) emoji.value = dial.emoji;
      if (active !== name) name.value = dial.name;
      if (active !== target) target.value = String(dial.target);
      for (const radio of row.querySelectorAll('input[type="radio"]')) {
        radio.checked = Number(radio.value) === dial.perTurn;
      }
      const count = countFor(state, id, getDay());
      row.querySelector(".today-label").textContent =
        `Today: ${count} ${dial.name.toLowerCase()}`;
      reset.disabled = count === 0;
    }
  }

  // Tap the dimmed backdrop to close.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });

  function close() {
    dialog.classList.add("closing");
    setTimeout(() => {
      dialog.classList.remove("closing");
      dialog.close();
    }, 220);
  }
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    close();
  });

  // Swipe the sheet down to dismiss.
  const body = dialog.querySelector(".sheet-body");
  let startY = null;
  body.addEventListener("pointerdown", (event) => {
    if (event.target.closest("input, button, label")) return;
    startY = event.clientY;
    body.setPointerCapture(event.pointerId);
  });
  body.addEventListener("pointermove", (event) => {
    if (startY === null) return;
    const dy = Math.max(0, event.clientY - startY);
    body.style.transform = `translateY(${dy}px)`;
  });
  const endSwipe = (event) => {
    if (startY === null) return;
    const dy = event.clientY - startY;
    startY = null;
    body.style.transform = "";
    if (dy > 80) close();
  };
  body.addEventListener("pointerup", endSwipe);
  body.addEventListener("pointercancel", endSwipe);

  render();
  return {
    render,
    open() {
      render();
      dialog.showModal();
      dialog.querySelector(".done").focus();
    },
  };
}
