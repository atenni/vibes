# Wombattle

A pocket-sized, mobile-first bush RTS in the spirit of Age of Empires.
Australian wildlife factions scavenge an abandoned roadside town to build a Big
Thing, while fire ants spread across the map.

**Status: draft.** The page is deployed but hidden from the homepage by
`<meta name="robots" content="noindex">`. Open `/wombattle/` directly to test.
Remove that tag to publish.

## Try it

Serve the repository root (for example `python3 -m http.server`) and open
`/wombattle/`. Add `?seed=42` to replay a particular map.

| Action          | Touch (landscape)             | Mouse / keyboard                |
| --------------- | ----------------------------- | ------------------------------- |
| Select a wombat | tap it                        | left-click                      |
| Box select      | hold still, then drag         | left-drag                       |
| Move selected   | tap the ground (or a tree)    | right-click                     |
| Select all      | **All** button                | `,`                             |
| Deselect        | **✕** button, or an empty box | `Esc`                           |
| Pan             | drag                          | right-drag, arrows or WASD      |
| Zoom            | pinch                         | wheel, trackpad pinch, `+`/`-`  |
| Jump            | tap the minimap               | click the minimap               |
| Debug overlay   | **Debug** button              | `` ` ``, or `?debug` in the URL |

So far wombats can walk round the map; gathering arrives in the next phase. In
the browser console, `wombattle.replay()` returns a record that reproduces the
current match exactly.

## How the code is organised

Dependencies point one way: `ui/` → `render/` → `sim/` ← `data/`. Nothing in
`sim/` or `data/` touches the browser, so Node tests all of it.

| Path                | Purpose                                                         |
| ------------------- | --------------------------------------------------------------- |
| `data/tuning.mjs`   | Every balance number, with a comment on its intent              |
| `data/factions.mjs` | Factions as data, so any faction can be played by a human or AI |
| `sim/world.mjs`     | The complete match state: plain, JSON-safe, sorted by entity id |
| `sim/commands.mjs`  | The only way to change the world; validated inside the sim      |
| `sim/tick.mjs`      | The fixed-step loop: commands, then systems in a fixed order    |
| `sim/systems/`      | One design concept per file, each opening with a design note    |
| `sim/fixed.mjs`     | Integer maths, because floats risk desyncs                      |
| `sim/rng.mjs`       | Seeded randomness stored in the world                           |
| `sim/hash.mjs`      | World fingerprints for desync detection and replay checks       |
| `sim/match.mjs`     | Matches as data: settings + commands = a replay                 |

Each file opens with a short design note explaining the concept it implements
and why it's built that way; start with `sim/world.mjs`.

### Determinism rules

The simulation is built for lockstep multiplayer, even while it's single player:
every machine runs the same simulation from the same commands.

1. Fixed 10 Hz ticks; the renderer interpolates.
2. Randomness only from `sim/rng.mjs`, never `Math.random`.
3. Integers only in world state (`hashWorld` throws on floats).
4. Always iterate in entity id order.
5. Change state only through commands.

`sim/determinism.test.mjs` replays long random command streams to enforce this.
Run the tests with `node --test wombattle/`.
