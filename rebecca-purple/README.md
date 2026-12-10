# Rebecca Purple

A specimen book of the 148 named colours of CSS. No dependencies or build step.

**Open:** https://vibes.atenni.com/rebecca-purple/

Named after `rebeccapurple` (#663399), added to CSS in 2014 in memory of Rebecca
Meyer.

## Features

- Browse all 148 names (139 distinct colours: `aqua`/`cyan`, `fuchsia`/`magenta`
  and the seven `gray`/`grey` pairs share a plate) by **family**, **spectrum**,
  **lightness** or **A–Z**, or on the **map**: hue across, lightness down, dot
  size for chroma.
- Search by name, keyword or hex.
- Open any colour for its keyword, hex, RGB, HSL and OKLCH (click to copy), its
  six nearest neighbours by perceptual distance and, for a few, a short note on
  where the name came from. Colours have shareable URLs such as `#papayawhip`.
- **Drift**: a screensaver that crossfades through every colour, in spectrum
  order or wandering at random, at three paces. Controls and cursor fade when
  idle, the screen is kept awake where the browser allows, and it can go full
  screen.
- Light and dark themes, and reduced motion is respected throughout.

## Keyboard

| Key   | Where     | Action                          |
| ----- | --------- | ------------------------------- |
| `/`   | Catalogue | Search                          |
| `D`   | Catalogue | Start Drift                     |
| ← / → | Detail    | Previous / next colour          |
| Space | Drift     | Pause or resume                 |
| ← / → | Drift     | Previous / next colour          |
| `F`   | Drift     | Full screen                     |
| Esc   | Anywhere  | Close the detail or leave Drift |

## How it works

- Spectrum order and the map use OKLCH hue, starting in the pinks so reds aren't
  split across both ends; colours with almost no chroma are treated as neutrals.
- Families are listed by hand in `catalogue.mjs`, because perception beats hue
  angles: `wheat` is a brown, whatever its hue says.
- Drift mixes in OKLab, so fades pass through believable in-between colours
  rather than grey. A faint noise texture (`grain.png`) dithers the soft
  gradients so they don't band on 8-bit displays.
- Text on a colour is a deep or pale tint of that colour's own hue, falling back
  to black or white when needed for WCAG AA contrast.

## Files

| File            | Purpose                                         |
| --------------- | ----------------------------------------------- |
| `names.mjs`     | The 148 names, HTML's original 16 and the notes |
| `colour.mjs`    | Colour conversions, mixing and contrast         |
| `catalogue.mjs` | Families, sort orders, neighbours, Drift order  |
| `drift.mjs`     | Drift paces and timing                          |
| `app.mjs`       | DOM wiring                                      |
| `fonts/`        | Fraunces (SIL Open Font License), Latin subset  |

```sh
node --test rebecca-purple/
```

## Font

[Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type, under
the SIL Open Font License (`fonts/OFL.txt`). The variable font was instanced at
`SOFT=50`, `WONK=0` and `wght=300–700`, then subset to Latin with `fonttools`,
which brings both styles to about 125 KB.
