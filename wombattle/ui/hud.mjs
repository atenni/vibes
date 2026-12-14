// The HUD: resources along the top, and a context panel that shows what you
// can do with whatever is selected.
//
// Design note: an RTS interface answers three questions at a glance:
//
// 1. **What have I got?** Resources and population, always visible. In AoE
//    you check these dozens of times a minute, so they never move.
// 2. **What is this?** A line describing the selection: what it is and,
//    for units, what they're doing ("Gathering sticks, 7/10").
// 3. **What can I do with it?** Buttons for the selection's abilities:
//    build menus for workers, training for buildings. Buttons you can't
//    afford stay visible but dimmed, and tapping one says what's missing,
//    so the player learns costs by using the interface.
//
// Panel buttons are rebuilt only when the *kind* of selection changes;
// numbers (resources, progress, affordability) are patched in place each
// update. Rebuilding every tick would recreate a button under the player's
// finger mid-tap.

import { BUILD_MENU, BUILDINGS } from "../data/buildings.mjs";
import { FACTIONS, unitDef } from "../data/factions.mjs";
import { RESOURCE_NODES } from "../data/resources.mjs";
import { TERRAIN } from "../data/terrain.mjs";
import { capacity, RESOURCES } from "../data/tuning.mjs";
import { canAfford, population } from "../sim/players.mjs";
import {
  getEntity,
  isBuilding,
  isNode,
  isUnit,
  terrainAt,
} from "../sim/world.mjs";

export const ICONS = {
  grubs: "🐛",
  sticks: "🪵",
  tin: "🥫",
  shinies: "✨",
  water: "💧",
};
export const RESOURCE_NAMES = {
  grubs: "grubs",
  sticks: "sticks",
  tin: "tin",
  shinies: "shinies",
  water: "water",
};

const escapeHtml = (s) =>
  String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const costHtml = (cost) =>
  Object.entries(cost)
    .map(
      ([r, n]) =>
        `<span class="cost" data-resource="${r}">${ICONS[r]}${n}</span>`,
    )
    .join(" ");

/** What's missing to afford `cost`, as words, or "" if affordable. */
export function shortfall(player, cost) {
  return Object.entries(cost)
    .filter(([r, n]) => player.resources[r] < n)
    .map(([r, n]) => `${n - player.resources[r]} more ${RESOURCE_NAMES[r]}`)
    .join(" and ");
}

/**
 * @param {{ resources: HTMLElement, panel: HTMLElement, notice: HTMLElement }} els
 * @param {(action: { type: string, kind?: string, index?: number }) => void} onAction
 */
export function createHud(els, onAction) {
  // Resource bar: built once, numbers patched.
  els.resources.innerHTML =
    RESOURCES.map(
      (r) =>
        `<button class="res" data-find="${r}" type="button" title="Find ${RESOURCE_NAMES[r]}"><span aria-hidden="true">${ICONS[r]}</span><output data-resource="${r}">0</output></button>`,
    ).join("") +
    `<span class="res pop" title="Population (wombats / housing)"><span aria-hidden="true">🐾</span><output data-pop>0/0</output></span>`;
  const resourceOutputs = Object.fromEntries(
    RESOURCES.map((r) => [
      r,
      /** @type {HTMLOutputElement} */ (
        els.resources.querySelector(`[data-resource="${r}"]`)
      ),
    ]),
  );
  const popOutput = /** @type {HTMLOutputElement} */ (
    els.resources.querySelector("[data-pop]")
  );

  els.panel.addEventListener("click", (e) => {
    const button = /** @type {HTMLElement | null} */ (
      /** @type {HTMLElement} */ (e.target).closest("[data-action]")
    );
    if (!button) return;
    onAction({
      type: /** @type {string} */ (button.dataset.action),
      kind: button.dataset.kind,
      index:
        button.dataset.index === undefined
          ? undefined
          : Number(button.dataset.index),
    });
  });

  let signature = "";
  let queueSignature = "";
  let noticeTimer = 0;

  /** Shows a short message, e.g. why a button didn't work. */
  function notice(text) {
    els.notice.textContent = text;
    els.notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (els.notice.hidden = true), 2500);
  }

  /**
   * @param {import("../sim/world.mjs").World} world
   * @param {number} playerId
   * @param {import("./controller.mjs").Selection} selection
   * @param {{ placing: { kind: string, ok: boolean, problem: string | null } | null, touch: boolean, selectedTile: { tx: number, ty: number } | null }} ui
   */
  function update(world, playerId, selection, ui) {
    const player = world.players[playerId];
    for (const r of RESOURCES) {
      const text = String(player.resources[r]);
      if (resourceOutputs[r].textContent !== text)
        resourceOutputs[r].textContent = text;
    }
    const pop = population(world, playerId);
    const popText = `${pop.used}/${pop.cap}`;
    if (popOutput.textContent !== popText) popOutput.textContent = popText;
    const housed = pop.used >= pop.cap;
    popOutput.parentElement?.classList.toggle("warn", housed);

    const view = describeSelection(world, playerId, selection, ui);
    if (view.signature !== signature) {
      signature = view.signature;
      queueSignature = "";
      els.panel.innerHTML = view.html;
      els.panel.hidden = view.html === "";
    }
    const info = els.panel.querySelector(".panel-info");
    if (info && info.textContent !== view.info) info.textContent = view.info;

    // Patch affordability on every costed button.
    for (const button of els.panel.querySelectorAll("[data-cost]")) {
      const cost = JSON.parse(
        /** @type {HTMLElement} */ (button).dataset.cost ?? "{}",
      );
      const ok = canAfford(player, cost);
      button.setAttribute("aria-disabled", String(!ok));
    }
    const confirm = els.panel.querySelector('[data-action="confirm"]');
    if (confirm) confirm.setAttribute("aria-disabled", String(!ui.placing?.ok));

    // Training queue chips: rebuilt when the queue changes, progress patched.
    const queueEl = els.panel.querySelector(".queue");
    const building =
      selection.building === null
        ? undefined
        : getEntity(world, selection.building);
    if (queueEl && isBuilding(building)) {
      const sig = building.queue.map((s) => s.kind).join(",");
      if (sig !== queueSignature) {
        queueSignature = sig;
        queueEl.innerHTML = building.queue
          .map(
            (s, i) =>
              `<button type="button" class="chip" data-action="cancel" data-index="${i}" title="Cancel and refund"><span>${escapeHtml(unitDef(s.kind).name)}</span><i style="--p:0"></i></button>`,
          )
          .join("");
      }
      const first = /** @type {HTMLElement | null} */ (
        queueEl.querySelector(".chip i")
      );
      if (first && building.queue[0]) {
        const p =
          building.queue[0].progress /
          unitDef(building.queue[0].kind).trainTicks;
        first.style.setProperty("--p", p.toFixed(3));
        first.parentElement?.classList.toggle("waiting", p >= 1 && housed);
      }
    }
  }

  return { update, notice };
}

/** Text and markup for the context panel. */
function describeSelection(world, playerId, selection, ui) {
  const verb = ui.touch ? "Tap" : "Click";
  const player = world.players[playerId];
  const faction = FACTIONS[player.faction];

  if (ui.placing) {
    const def = BUILDINGS[ui.placing.kind];
    const info = ui.placing.problem
      ? `${def.name}: ${ui.placing.problem}`
      : ui.touch
        ? `${def.name}: tap to move it, tap again or ✓ to place`
        : `${def.name}: click to place, Shift-click to place more`;
    const confirm = ui.touch
      ? `<button type="button" class="primary" data-action="confirm">✓ Place</button>`
      : "";
    return {
      signature: `placing:${ui.placing.kind}:${ui.touch}`,
      info,
      html: `<p class="panel-info"></p><div class="panel-buttons">${confirm}<button type="button" data-action="cancelPlace">Cancel</button></div>`,
    };
  }

  if (selection.units.length > 0) {
    const units = selection.units
      .map((id) => getEntity(world, id))
      .filter(isUnit);
    const workers = units.filter((u) => unitDef(u.kind).worker);
    let info;
    if (units.length === 1) {
      info = `${unitDef(units[0].kind).name} · ${activity(world, units[0])}`;
    } else {
      const idle = units.filter((u) => u.order === null).length;
      info = `${units.length} ${pluralName(units[0].kind)}${idle ? ` · ${idle} idle` : ""}`;
    }
    if (workers.length > 0) {
      info += ` · ${verb} a resource to gather`;
      const buttons = BUILD_MENU.filter((k) => faction.builds.includes(k))
        .map((k) => {
          const def = BUILDINGS[k];
          return `<button type="button" data-action="place" data-kind="${k}" data-cost='${JSON.stringify(def.cost)}' title="${escapeHtml(def.blurb)}"><b>${escapeHtml(def.name)}</b><small>${costHtml(def.cost)}</small></button>`;
        })
        .join("");
      return {
        signature: "workers",
        info,
        html: `<p class="panel-info"></p><div class="panel-buttons">${buttons}${STOP}</div>`,
      };
    }
    return {
      signature: "units",
      info,
      html: `<p class="panel-info"></p><div class="panel-buttons">${STOP}</div>`,
    };
  }

  const building =
    selection.building === null
      ? undefined
      : getEntity(world, selection.building);
  if (isBuilding(building)) {
    const def = BUILDINGS[building.kind];
    if (!building.done) {
      const pct = Math.floor((100 * building.progress) / def.buildTicks);
      return {
        signature: `site:${building.id}`,
        info: `${def.name} · being built, ${pct}% · Select wombats and ${verb.toLowerCase()} it to help`,
        html: `<p class="panel-info"></p>`,
      };
    }
    if (def.yields) {
      return {
        signature: `garden:${building.id}`,
        info: `${def.name} · ${building.amount} ${def.yields.gives} left · ${def.blurb}`,
        html: `<p class="panel-info"></p>`,
      };
    }
    const pop = population(world, playerId);
    let info = `${def.name} · ${building.hp} hp`;
    if (def.trains.length > 0) {
      info +=
        building.queue.length > 0 && pop.used >= pop.cap
          ? " · Out of room: build a Burrow"
          : ` · ${verb} the map to set where new wombats go`;
      const buttons = def.trains
        .map((k) => {
          const u = unitDef(k);
          return `<button type="button" data-action="train" data-kind="${k}" data-cost='${JSON.stringify(u.cost)}' title="Train a ${escapeHtml(u.name.toLowerCase())}"><b>${escapeHtml(u.name)}</b><small>${costHtml(u.cost)}</small></button>`;
        })
        .join("");
      return {
        signature: `trainer:${building.id}`,
        info,
        html: `<p class="panel-info"></p><div class="panel-buttons">${buttons}<div class="queue" aria-label="Training queue"></div></div>`,
      };
    }
    info += ` · ${def.blurb}`;
    return {
      signature: `building:${building.id}`,
      info,
      html: `<p class="panel-info"></p>`,
    };
  }

  const inspected =
    selection.inspect === null
      ? undefined
      : getEntity(world, selection.inspect);
  if (isNode(inspected)) {
    const def = RESOURCE_NODES[inspected.kind];
    return {
      signature: `inspect:${inspected.id}`,
      info: `${def.name} · ${inspected.amount} ${def.gives} · Select wombats, then ${verb.toLowerCase()} it to gather`,
      html: `<p class="panel-info"></p>`,
    };
  }
  if (isUnit(inspected) || isBuilding(inspected)) {
    const name = isUnit(inspected)
      ? unitDef(inspected.kind).name
      : BUILDINGS[inspected.kind].name;
    const owner =
      inspected.owner === playerId ? "Yours" : `Player ${inspected.owner + 1}`;
    return {
      signature: `inspect:${inspected.id}`,
      info: `${name} · ${owner} · ${inspected.hp} hp`,
      html: `<p class="panel-info"></p>`,
    };
  }
  if (ui.selectedTile) {
    const t = terrainAt(world, ui.selectedTile.tx, ui.selectedTile.ty);
    if (t >= 0) {
      const key = TERRAIN[t].key;
      const label =
        key === "water"
          ? "Billabong: the only water. Send wombats to fetch it"
          : key[0].toUpperCase() + key.slice(1);
      return {
        signature: "tile",
        info: label,
        html: `<p class="panel-info"></p>`,
      };
    }
  }
  return {
    signature: "none",
    info: `${verb} a wombat to start, or your Den to train more`,
    html: `<p class="panel-info"></p>`,
  };
}

const STOP = `<button type="button" data-action="stop" title="Stop (S)"><b>Stop</b></button>`;

const pluralName = (kind) => `${unitDef(kind).name.toLowerCase()}s`;

/** What a unit is up to, in a few words. */
export function activity(world, unit) {
  const order = unit.order;
  const load = unit.carried
    ? ` (${unit.carried}/${capacity(world.players[unit.owner].age)})`
    : "";
  if (!order)
    return unit.carried
      ? `Idle, carrying ${unit.carried} ${unit.carry}`
      : "Idle";
  if (order.type === "move") return "Walking";
  if (order.type === "build") {
    const site = getEntity(world, order.target);
    return isBuilding(site)
      ? `Building a ${BUILDINGS[site.kind].name.toLowerCase()}`
      : "Building";
  }
  const what = RESOURCE_NAMES[order.resource];
  if (order.phase === "return") return `Taking ${what} home${load}`;
  if (order.phase === "work") return `Gathering ${what}${load}`;
  return `Off to gather ${what}${load}`;
}
