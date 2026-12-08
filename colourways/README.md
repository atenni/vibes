# Colourways

A colour palette generator in the spirit of the old Coolors. No dependencies or
build step; everything runs in the browser.

**Open:** https://vibes.atenni.com/colourways/

## Features

- Press Space (or Generate) for a new palette of 2–10 colours (5 by default).
  Lock colours you like and the rest are chosen to suit them.
- Harmonies: Auto, Monochromatic, Analogous, Complementary, Split complementary,
  Triadic, Tetradic and Square. Start from any colour with the colour picker.
- Palette from an image: choose, drop or paste a photo. The image never leaves
  the device.
- Show codes as HEX, RGB, HSL, HSB, CMYK, LAB or OKLCH. Click a code to copy it;
  Copy palette copies every code, one per line.
- Save favourites to `localStorage`, download a JSON backup and import it on
  another browser.
- Export as plain codes, CSS custom properties, JSON or an SVG image.
- Visualise the palette on sample designs: landing page, dashboard, mobile app,
  business cards, logos, posters, patterns and illustrations.
- Full screen hides everything but the swatches. Undo and redo with ⌘Z / ⇧⌘Z.
- The palette and locks live in the URL hash (`#931f1d-937b63!-…`, `!` marks a
  lock), so any palette can be shared or bookmarked.

## Keyboard

| Key      | Action                                                                         |
| -------- | ------------------------------------------------------------------------------ |
| Space    | Generate                                                                       |
| L        | Lock or unlock the colour under the pointer                                    |
| C        | Copy the colour under the pointer                                              |
| S        | Save or unsave the palette                                                     |
| F / Esc  | Enter / leave full screen                                                      |
| ⌘Z / ⇧⌘Z | Undo / redo                                                                    |
| Paste    | An image opens the extractor; a hex code replaces the colour under the pointer |

## How it works

- **Harmonies** are built in [OKLCH](https://bottosson.github.io/posts/oklab/),
  where equal hue steps look equally far apart (HSL's do not). Each palette
  picks a mood (balanced, muted, vivid, pastel or deep) that fixes its lightness
  range and chroma, so colours belong together. Colours outside sRGB keep their
  lightness and hue and lose chroma until they fit, rather than being clipped.
- **Image extraction** shrinks the image to 160 px, clusters the pixels with
  k-means++ in OKLab, then snaps each cluster to its closest real pixel so the
  colours are ones actually in the photo.
- **Visualise** designs are inline SVGs painted through CSS custom properties.
  Palettes of any size are mapped onto five roles from darkest to lightest, plus
  the most colourful colour as an accent, and text colours are picked for WCAG
  contrast.

## Files

| File          | Purpose                                                  |
| ------------- | -------------------------------------------------------- |
| `colour.mjs`  | Conversions, gamut mapping, contrast and display formats |
| `harmony.mjs` | Palette generation and seeded randomness                 |
| `extract.mjs` | Palette extraction from RGBA pixels                      |
| `roles.mjs`   | Maps a palette onto the designs' colour roles            |
| `designs.mjs` | The Visualise designs                                    |
| `share.mjs`   | URL hash and export formats                              |
| `store.mjs`   | Saved palettes and preferences                           |
| `history.mjs` | Undo and redo                                            |
| `app.mjs`     | DOM wiring                                               |

Everything except `app.mjs` is free of the DOM and tested with Node:

```sh
node --test colourways/
```
