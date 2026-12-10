# Daily Dial

Count daily reps by turning a dial. A rework of
[pwa-daily-counter](https://github.com/atenni/pwa-daily-counter) for Vibes: same
idea (two wheel counters, a target each, draft then save, fresh every day),
rebuilt as dependency-free ES modules.

## Using it

- **Turn** a dial clockwise to add reps, anticlockwise to take them away. Each
  tick on the bezel is one rep; a full turn is 20 by default (5, 10, 20, 25 or
  50 in settings). The ring previews the change before you commit.
- **Save** commits the draft; **×**, or tapping anywhere else, cancels it.
  Saving shows an **Undo** toast for five seconds.
- **Settings** (top right) sets each dial's emoji, name, daily target and reps
  per turn, and can reset today's count (also undoable).
- Keyboard: focus a dial, then arrows (±1), Page Up/Down (±10), Enter to save
  and Escape to cancel.

Hitting a target pops the ring with confetti and a buzz (where vibration is
supported). Two or more consecutive days at target show a streak; an unfinished
today doesn't break it. The week strip under each dial shows the last seven
days.

## What changed from the original

- Counts are filed per local calendar day rather than wiped at midnight, which
  gives the week strip and streaks for free. The view rolls over at midnight
  even if the app is left open, and on returning to it.
- Turning backwards removes reps, so a mistaken save is fixable without a full
  reset; drafts can't go below zero.
- Adjustable reps per turn, editable names, undo, keyboard access and a native
  `<dialog>` bottom sheet (swipe down, tap outside or Escape to close).
- Emoji input is grapheme-aware, so skin tones and ZWJ sequences such as 🏋️‍♀️ stay
  whole.

## Data

One `localStorage` key, `daily-dial:v1`, holding the dial settings and a
`{ "YYYY-MM-DD": { "a": 40, "b": 25 } }` map. Days older than about 400 are
pruned. Nothing leaves the device.

The page has its own web app manifest, so it installs to the home screen as
"Daily Dial" with its own icon, and uses the site's service worker for offline
use after the first visit.

## Files

| File            | Role                                                    |
| --------------- | ------------------------------------------------------- |
| `tally.mjs`     | Pure state: days, counts, streaks, validation           |
| `dial-math.mjs` | Pure geometry: pointer angle to whole reps              |
| `store.mjs`     | `localStorage` load/save and cross-tab sync             |
| `dial-view.mjs` | One dial card: drag, draft, ring, week strip, confetti  |
| `settings.mjs`  | Settings bottom sheet                                   |
| `app.mjs`       | Wiring, undo toast and midnight rollover                |
| `icon-*.png`    | Home screen icons, rendered from `icon.svg` with `sips` |

## Tests

```sh
node --test daily-dial/
```
