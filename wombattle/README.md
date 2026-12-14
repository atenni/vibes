# Wombattle

A pocket-sized, mobile-first bush RTS in the spirit of Age of Empires. Lead a
crew of wombats in a solo time trial. How fast can you open the Big Banana?

## Try it

Serve the repository root (for example `python3 -m http.server`) and open
`/wombattle/`. Add `?seed=42` to replay a particular map.

New here? Choose **Learn to play** before your first order, or open
`/wombattle/?tutorial&seed=42`. Follow the mint outline through five lessons:
gather food, train a worker, build a Burrow, save up and advance to Tin. The
guide then offers tips all the way to opening night. Hide it with the ✕ on the
tutorial card or toggle it under **?** at any point. This is your actual match:
no reset, free resources or extra commands.

The controls follow the most common conventions for each device, and share one
rule: **a tap or click does the obvious thing to what's under it.** With wombats
selected, that means clicking the map moves them. Press `?` in the game for a
summary.

| Action             | Touch (landscape)                                | Mouse / trackpad                                        |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------- |
| Select a wombat    | tap it                                           | click it                                                |
| Select several     | hold, then drag a box                            | drag a box; Shift- or ⌘-click to add                    |
| Select all of kind | double-tap one                                   | double-click one                                        |
| Move               | tap the map                                      | click the map (right-click also works)                  |
| Gather             | tap a tree, log, junk, shinies or the billabong  | click it                                                |
| Help build         | tap a foundation                                 | click it                                                |
| Build              | pick from the panel, tap a spot, then ✓          | pick from the panel, click a spot (Shift to place more) |
| Train              | tap your Den (or **Den**), then **Wombat**       | `H`, then **Wombat**                                    |
| Rally point        | with the Den selected, tap the map or a resource | click it                                                |
| Next idle wombat   | **Idle** button                                  | `.`                                                     |
| Select all         | **All** button                                   | ⌘A / Ctrl+A                                             |
| Deselect, cancel   | **✕** button                                     | `Esc`                                                   |
| Pan                | drag                                             | two-finger scroll, arrows/WASD, Space-drag, middle-drag |
| Zoom               | pinch                                            | pinch, ⌘/Ctrl-scroll, `+`/`-`                           |
| Jump               | tap the minimap                                  | click the minimap                                       |
| Controls           | **?** button                                     | `?`                                                     |
| Debug overlay      | **Debug** button                                 | `` ` ``, or `?debug` in the URL                         |

The cursor previews what a click will do: a pointer over things you can select,
a crosshair where a click would send your wombats.

## Race to opening night

The clock starts with your first order. Open **🍌 Plan** under the resource bar
to pause, check costs and advance. The bar shows what's still missing; tap a
resource at the top to locate a source near your selection or home. Try a
Stockpile by the billabong instead of hauling every bucket home.

- **Stick → Tin:** spend grubs on more workers now, or save for the upgrade? In
  Tin each worker carries 15 instead of 10.
- **Tin → Neon:** construction speed doubles. Select your crew and open the plan
  to place the Big Banana. With no workers selected, all pitch in.
- **Opening party:** hold for two minutes. Bank 60 fresh grubs, 60 water or 45
  shinies during the party to cut 20 seconds per goal. No need to save them up:
  only deliveries after construction count.

Gold is 12 minutes, silver 16, bronze 20. There's no hard timeout or active
opponent yet. The report shows cumulative idle worker time (two idle workers for
a minute count as two minutes), age timings, stock levels sampled every 15
seconds and total deliveries. Try the same seed to beat your local record
(stored per map and simulation version) or start a fresh map.

## Economy

Gather grubs, sticks, tin, shinies and water; build Burrows (housing),
Stockpiles (drop-offs) and Gardens (replant when harvested); and train more
wombats at the Den. Numbers live in `data/tuning.mjs`, `data/buildings.mjs` and
`data/factions.mjs`. In the browser console, `wombattle.replay()` returns a
record that reproduces the current match exactly.

## How the code is organised

Dependencies point one way: `ui/` → `render/` → `sim/` ← `data/`. Nothing in
`sim/` or `data/` touches the browser, so Node tests all of it.

| Path                           | Purpose                                                         |
| ------------------------------ | --------------------------------------------------------------- |
| `data/tuning.mjs`              | Every balance number, with a comment on its intent              |
| `data/factions.mjs`            | Factions as data, so any faction can be played by a human or AI |
| `sim/world.mjs`                | The complete match state: plain, JSON-safe, sorted by entity id |
| `sim/commands.mjs`             | The only way to change the world; validated inside the sim      |
| `sim/tick.mjs`                 | The fixed-step loop: commands, then systems in a fixed order    |
| `sim/systems/`                 | One design concept per file, each opening with a design note    |
| `sim/fixed.mjs`                | Integer maths, because floats risk desyncs                      |
| `sim/rng.mjs`                  | Seeded randomness stored in the world                           |
| `sim/hash.mjs`                 | World fingerprints for desync detection and replay checks       |
| `sim/match.mjs`                | Matches as data: settings + commands = a replay                 |
| `sim/map.mjs`                  | Seeded, symmetric map generation: fair starts, contested centre |
| `sim/grid.mjs`, `sim/path.mjs` | Walkability and A* pathfinding                                  |
| `sim/systems/movement.mjs`     | Following paths; separation so units don't stack                |
| `sim/systems/economy.mjs`      | The gather → carry → drop off loop                              |
| `sim/systems/construction.mjs` | Foundations, builders and build time                            |
| `sim/systems/production.mjs`   | Training queues, housing and rally points                       |
| `sim/systems/victory.mjs`      | Hold countdown, deliveries and match statistics                 |
| `ui/tutorial.mjs`              | Choose a lesson from live match state                           |
| `ui/guide.mjs`                 | Highlight the next control or resource                          |
| `ui/report.mjs`                | Race plan, medals and finish report                             |
| `sim/nav.mjs`                  | Paths to a point, or to stand beside something solid            |
| `data/buildings.mjs`           | Den, Burrow, Stockpile, Garden                                  |
| `ui/hud.mjs`                   | Resource bar and the context panel                              |
| `render/iso.mjs`               | 2:1 isometric projection and its inverse (tap → tile)           |
| `render/camera.mjs`            | Pan, anchor-preserving zoom, map limits                         |
| `render/renderer.mjs`          | Culling, painter's algorithm, sprite picking, interpolation     |
| `render/overlay.mjs`           | Debug overlay: blocked tiles, paths, unit radii                 |
| `ui/gestures.mjs`              | Touch and mouse presses → tap, pan, pinch, box select           |
| `ui/wheel.mjs`                 | Trackpad scroll pans, pinch zooms                               |
| `ui/controller.mjs`            | Context actions: what a click or tap means given the selection  |
| `net/local.mjs`                | The command link; the seam where multiplayer will plug in       |
| `app.mjs`                      | Wires the layers together and runs the fixed-step game loop     |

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
