// Design note: the same button answers “what next?” during a run and
// “what cost me time?” afterwards. Planning pauses the solo clock. A map
// record gives a reason to try a different opening on identical terrain.
import {
  AGES,
  BONUS,
  MEDALS,
  RESOURCES,
  SAMPLE_INTERVAL,
  TICKS_PER_SECOND,
  capacity,
  buildRate,
  HOLD,
} from "../data/tuning.mjs";
import { BUILDINGS } from "../data/buildings.mjs";
import { FACTIONS } from "../data/factions.mjs";
import { getEntity, SIM_VERSION } from "../sim/world.mjs";
import { deliveries, remaining } from "../sim/systems/victory.mjs";
import { ICONS } from "./hud.mjs";

function clock(ticks) {
  const s = Math.floor(ticks / TICKS_PER_SECOND);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
const precise = (ticks) =>
  clock(ticks) +
  "." +
  Math.floor(((ticks % TICKS_PER_SECOND) * 10) / TICKS_PER_SECOND);
const countdown = (ticks) => clock(ticks + TICKS_PER_SECOND - 1);
const perks = [
  "",
  `Carry ${capacity(1)} per trip`,
  `${buildRate(2)}× construction speed`,
];

// Each sparkline has its own scale. These are bank balances, not lifetime
// totals: a cliff is a purchase, a flat patch can reveal a stalled supply.
function chart(player, tick, key) {
  const values = player.stats.history.map((sample) => sample[key]);
  if (tick % SAMPLE_INTERVAL) values.push(player.resources[key]);
  const peak = Math.max(1, ...values);
  const points = values.map(
    (value, i) =>
      `${(Math.min(i * SAMPLE_INTERVAL, tick) * 200) / tick},${24 - (value * 22) / peak}`,
  );
  return `<div class="trend"><span>${ICONS[key]} ${key}</span><svg viewBox="0 0 200 26" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.join(" ")}" /></svg><b>${player.stats.gathered[key]}</b></div>`;
}

function record(seed, tick) {
  const key = `wombattle:${SIM_VERSION}:${seed}`;
  try {
    const best = Number(localStorage.getItem(key));
    if (best > 0 && best <= tick) return `Map best ${precise(best)}`;
    localStorage.setItem(key, String(tick));
    return best > 0
      ? `New best · ${precise(best - tick)} faster`
      : "First finish on this map";
  } catch {
    return `Map ${seed}`;
  }
}

/** @param {import('../sim/world.mjs').World} world */
export function createRace(world, id, seed, { advance, place, focus, notice }) {
  const player = world.players[id];
  const kind = FACTIONS[player.faction].landmark;
  const def = BUILDINGS[kind];
  const button = document.querySelector("#race");
  const title = button.querySelector("strong");
  const detail = button.querySelector("span");
  const dialog = document.querySelector("#score");
  const target = () => MEDALS.find((m) => world.tick <= m.ticks);
  const partyStatus = () =>
    deliveries(player)
      .map(
        ({ key, amount, goal }) =>
          `${ICONS[key]}${amount === goal ? "✓" : `${amount}/${goal}`}`,
      )
      .join("  ");
  const costs = (cost) =>
    Object.entries(cost)
      .map(
        ([key, n]) =>
          `<span class="${player.resources[key] >= n ? "met" : ""}">${ICONS[key]}${n}</span>`,
      )
      .join(" ");
  const medals = MEDALS.map((m) => `${m.name} ${clock(m.ticks)}`).join(" · ");
  let lastAge = 0;
  let lastBonuses = -1;

  function plan() {
    const next = AGES[player.age + 1];
    const site = getEntity(world, player.landmark);
    const cost = next?.cost ?? def.cost;
    const missing = Object.entries(cost)
      .filter(([key, n]) => player.resources[key] < n)
      .map(([key, n]) => `${n - player.resources[key]} ${key}`)
      .join(", ");
    const action = site
      ? "Show site"
      : next
        ? `Advance to ${next.name}`
        : `Place ${def.name}`;
    const hint = player.party
      ? `${partyStatus()} · Deliver fresh loads for −${clock(BONUS)} each`
      : site
        ? "Send more workers to the foundation to build faster."
        : missing
          ? `Still need ${missing}. Use the resource bar to find supplies.`
          : next
            ? perks[player.age + 1]
            : "Uses selected workers, or all workers if none are selected.";
    dialog.innerHTML = `<small>PAUSED · ${clock(world.tick)} · ${medals}</small>
    <h2 id="score-title">🍌 Race to the ${def.name}</h2>
    ${AGES.slice(1)
      .map(
        ({ name, cost }, i) =>
          `<div class="stage"><b>${name} Age</b><span>${perks[i + 1]}</span><strong>${player.age > i ? "✓ " + clock(player.stats.ages[i + 1]) : costs(cost)}</strong></div>`,
      )
      .join("")}
    <div class="stage"><b>${def.name}</b><span>Hold for ${clock(HOLD)}</span><strong>${site ? "✓ Placed" : costs(def.cost)}</strong></div>
    <p>${hint}</p><div class="choices"><button data-close>Resume</button><button class="go" ${!site && missing ? "disabled" : ""}>${action}</button></div>`;
    dialog.querySelector("[data-close]").onclick = () => dialog.close();
    dialog.querySelector(".go").onclick = () => {
      dialog.close();
      if (site) focus(site);
      else if (next) advance(player.age + 1);
      else place(kind);
    };
    dialog.showModal();
  }
  button.addEventListener("click", plan);

  // A short shower of gold on opening night. UI randomness never enters
  // the replay or changes how long the match takes.
  function celebrate() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < 36; i++) {
      const piece = document.createElement("i");
      piece.className = "confetti";
      dialog.append(piece);
      const x = Math.random() * dialog.clientWidth;
      piece.animate(
        [
          { transform: `translate(${x}px,-12px)` },
          {
            transform: `translate(${x + Math.random() * 100 - 50}px,${dialog.clientHeight}px) rotate(540deg)`,
          },
        ],
        { duration: 1100 + Math.random() * 900, delay: Math.random() * 350 },
      ).onfinish = () => piece.remove();
    }
  }

  function report() {
    const tick = world.tick;
    const { ages, idle } = player.stats;
    const medal = target()?.name ?? "Finished";
    dialog.innerHTML = `<small>MAP ${seed} · ${record(seed, tick)}</small>
      <h2 id="score-title">🍌 Open for business! · ${medal} ${precise(tick)}</h2>
      <p>Tin ${clock(ages[1])} · Neon ${clock(ages[2])} · Built ${clock(player.party.start)} · Idle worker time ${clock(idle)}</p>
      <small>BANK OVER TIME · EACH ROW SCALED SEPARATELY <b>TOTAL GATHERED</b></small>
      ${RESOURCES.map((key) => chart(player, tick, key)).join("")}
      <p>${medals}</p><div class="choices"><button data-new>New map</button><button class="go">Race this map again</button></div>`;
    dialog.querySelector("[data-new]").onclick = () =>
      location.assign(location.pathname);
    dialog.querySelector(".go").onclick = () =>
      location.assign(`?seed=${seed}`);
    dialog.oncancel = (e) => e.preventDefault();
    dialog.showModal();
    celebrate();
  }

  function update() {
    if (world.winner !== null) {
      report();
      return;
    }
    const next = AGES[player.age + 1];
    const site = getEntity(world, player.landmark);
    const need = Object.entries(next?.cost ?? def.cost)
      .filter(([r, n]) => n > player.resources[r])
      .map(([r, n]) => `${ICONS[r]}${n - player.resources[r]}`);
    const ready = !site && !need.length;
    button.classList.toggle("ready", ready);
    title.textContent = `🍌 ${clock(world.tick)} · ${AGES[player.age].name} Age › ${next?.name ?? def.name}  ⏸`;
    detail.textContent = player.party
      ? `${countdown(remaining(player, world.tick))} · ${partyStatus()}`
      : site
        ? `Building ${Math.floor((100 * site.progress) / def.buildTicks)}% · Send more builders`
        : ready
          ? next
            ? "Advance now →"
            : "Ready to build →"
          : `Need ${need.join(" ")} · Plan ›`;
    if (player.age !== lastAge) {
      lastAge = player.age;
      notice(`${AGES[player.age].name} Age! ${perks[player.age]}`);
    }
    if (player.party) {
      const earned = deliveries(player).filter(
        (d) => d.amount === d.goal,
      ).length;
      if (lastBonuses < 0)
        notice(`Opening party! Deliver fresh loads for −${clock(BONUS)} each`);
      else if (earned > lastBonuses)
        notice(
          `Party supplies delivered! −${clock((earned - lastBonuses) * BONUS)}`,
        );
      lastBonuses = earned;
    }
  }
  return {
    update,
    get open() {
      return dialog.open;
    },
  };
}
