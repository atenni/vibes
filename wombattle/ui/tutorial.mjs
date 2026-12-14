// Design note: teach the live game, not a scripted sequence of clicks.
// Read the settlement to decide what to teach next. That lets a player do
// things early, make a mistake or switch the guide on halfway through a run.
// No tutorial commands, free resources or exceptions to the replay rules.
import { BUILDINGS } from "../data/buildings.mjs";
import { FACTIONS, unitDef } from "../data/factions.mjs";
import { AGES, BONUS, TICKS_PER_SECOND } from "../data/tuning.mjs";
import { STARTING_WORKERS } from "../sim/match.mjs";
import { deliveries } from "../sim/systems/victory.mjs";
import { getEntity, isBuilding, isUnit } from "../sim/world.mjs";
import { ICONS } from "./hud.mjs";

const sources = {
  grubs: "grub log or Garden",
  sticks: "gum tree",
  tin: "junk pile",
  shinies: "pile of bottle caps",
  water: "billabong",
};

/** @param {import('../sim/world.mjs').World} world
 * @param {number} id
 * @param {import('./controller.mjs').Selection} selection
 * @param {{touch:boolean, placing?:{kind:string,shown:boolean,ok:boolean}|null, found?:string|null}} ui */
export function lesson(world, id, selection, { touch, placing, found }) {
  const player = world.players[id];
  const faction = FACTIONS[player.faction];
  const worker = unitDef(faction.worker);
  const own = world.entities.filter((e) => e.owner === id);
  const workers = own.filter((e) => isUnit(e) && e.kind === faction.worker);
  const selected = selection.units.length > 0;
  const verb = touch ? "Tap" : "Click";
  const tip = (title, text, highlight = null) => ({ title, text, highlight });
  const all = (title) =>
    tip(
      title,
      `${verb} All to select your crew, or choose one worker on the map.`,
      "#select-all",
    );
  const working = (key) =>
    workers.some((e) => e.order?.type === "gather" && e.order.resource === key);

  if (placing) {
    const title = `Place your ${BUILDINGS[placing.kind].name}`;
    if (touch && placing.shown && placing.ok)
      return tip(
        title,
        "Green means it fits. Tap ✓ Place to send your builders.",
        '[data-action="confirm"]',
      );
    return tip(
      title,
      `${verb} clear grass away from roads and workers. ${touch ? "Move the preview until it turns green." : "Green fits; red is blocked."}`,
    );
  }

  function gather(title, key) {
    if (
      key === "grubs" &&
      !world.entities.some(
        (e) =>
          e.kind === "grubLog" ||
          (e.kind === "garden" && e.owner === id && e.done && e.amount),
      )
    ) {
      if (!own.some((e) => e.kind === "garden")) {
        const need = supply("Supply a Garden", BUILDINGS.garden.cost);
        if (need) return need;
      }
      return build("Grow more grubs", "garden");
    }
    if (!selected) return all(title);
    if (found === key)
      return {
        ...tip(
          title,
          `${verb} the ${sources[key]} in the circle. Workers bring loads back automatically.`,
        ),
        showSource: true,
      };
    return tip(
      title,
      `${verb} ${ICONS[key]} in the top bar to find ${key}. Then choose the ${sources[key]} on the map.`,
      `[data-find="${key}"]`,
    );
  }

  function build(title, kind) {
    const site = own.find((e) => e.kind === kind && !e.done);
    if (site) {
      const pct = Math.floor(
        (100 * site.progress) / BUILDINGS[kind].buildTicks,
      );
      const busy = workers.some(
        (e) => e.order?.type === "build" && e.order.target === site.id,
      );
      if (!busy && !selected) return all(title);
      return tip(
        `${BUILDINGS[kind].name} · ${pct}%`,
        busy
          ? "Builders return to gathering when done. More workers finish faster."
          : `${verb} the unfinished foundation to resume building.`,
      );
    }
    if (!selected) return all(title);
    return tip(
      title,
      `${verb} ${BUILDINGS[kind].name} below. ${BUILDINGS[kind].blurb}`,
      `[data-action="place"][data-kind="${kind}"]`,
    );
  }

  // Don't ask a player to spend a resource they don't have. If all jobs
  // are covered, explain the walking tax instead of issuing a busywork task.
  function supply(title, cost) {
    const missing = Object.keys(cost).filter(
      (key) => player.resources[key] < cost[key],
    );
    if (!missing.length) return null;
    // Keep the same goal until it is banked. Otherwise sending the whole
    // crew back and forth between two shortages never fills either one.
    const key = missing[0];
    const other = missing.find((k) => !working(k));
    if (working(key) && other && workers.some((w) => !w.order)) {
      if (
        selection.units.length === 1 &&
        !getEntity(world, selection.units[0])?.order
      )
        return gather(`Split the crew · Collect ${other}`, other);
      return tip(
        title,
        `Your crew is gathering ${key}. ${verb} Idle to put a spare worker on ${other}.`,
        "#idle",
      );
    }
    if (working(key))
      return tip(
        `${title} · ${cost[key] - player.resources[key]} more ${key}`,
        "Loads count at drop-off. A Stockpile near distant supplies saves walking.",
      );
    return gather(
      `${title} · ${cost[key] - player.resources[key]} more ${key}`,
      key,
    );
  }

  if (player.age === 0) {
    const queued = own.some(
      (e) =>
        isBuilding(e) && e.queue.some((slot) => slot.kind === faction.worker),
    );
    const trained = workers.length > STARTING_WORKERS;
    if (!player.stats.gathered.grubs && !working("grubs")) {
      if (!selected)
        return tip(
          "1/5 · Road to the Big Banana",
          `First, gather food. ${verb} All to select your crew. There's no time limit.`,
          "#select-all",
        );
      return gather("1/5 · Gather food", "grubs");
    }
    if (!trained && !queued) {
      const need = supply("Food for a worker", worker.cost);
      if (need) return need;
      const title = "2/5 · Grow your crew";
      const den = getEntity(world, selection.building);
      if (den?.kind !== faction.home || !den.done)
        return tip(
          title,
          `${verb} Den to visit your base. Food pays for new workers.`,
          "#home",
        );
      return tip(
        title,
        `${verb} ${worker.name} below to train one. The bar shows training progress.`,
        '[data-action="train"]',
      );
    }
    if (!player.stats.gathered.grubs)
      return tip(
        "Food on the way",
        "Watch the grub count rise when your workers reach the Den.",
      );
    if (!own.some((e) => e.kind === "burrow" && e.done)) {
      const title = "3/5 · House five more workers";
      if (!own.some((e) => e.kind === "burrow")) {
        const need = supply(title, BUILDINGS.burrow.cost);
        if (need) return need;
      }
      return build(title, "burrow");
    }
  }
  const next = AGES[player.age + 1];
  if (next) {
    const need = supply(
      player.age ? "Basics complete! Next: Neon" : "4/5 · Save for Tin",
      next.cost,
    );
    if (need) return need;
    return tip(
      player.age ? "Unlock faster building" : "5/5 · Advance an age",
      `${verb} 🍌 to pause and choose Advance to ${next.name}.`,
      "#race",
    );
  }
  if (!player.landmark) {
    const landmark = BUILDINGS[faction.landmark];
    return (
      supply("Neon unlocked · Save for opening night", landmark.cost) ??
      tip(
        "Build the " + landmark.name,
        `${verb} 🍌 to place it. With no workers selected, everyone helps.`,
        "#race",
      )
    );
  }
  if (!player.party) return build("Raise the landmark", faction.landmark);
  const goal = deliveries(player).find((d) => d.amount < d.goal);
  return goal && !working(goal.key)
    ? gather(
        `Party · Save ${BONUS / TICKS_PER_SECOND}s with ${goal.key}`,
        goal.key,
      )
    : tip(
        "Opening night",
        "Keep the landmark standing until the countdown ends.",
      );
}
