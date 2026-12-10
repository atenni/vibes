// The named colours of CSS Color 4, written with spaces between words for
// display. The CSS keyword is the name with the spaces removed.

const LIST = `
alice blue #f0f8ff
antique white #faebd7
aqua #00ffff
aquamarine #7fffd4
azure #f0ffff
beige #f5f5dc
bisque #ffe4c4
black #000000
blanched almond #ffebcd
blue #0000ff
blue violet #8a2be2
brown #a52a2a
burlywood #deb887
cadet blue #5f9ea0
chartreuse #7fff00
chocolate #d2691e
coral #ff7f50
cornflower blue #6495ed
cornsilk #fff8dc
crimson #dc143c
cyan #00ffff
dark blue #00008b
dark cyan #008b8b
dark goldenrod #b8860b
dark gray #a9a9a9
dark green #006400
dark grey #a9a9a9
dark khaki #bdb76b
dark magenta #8b008b
dark olive green #556b2f
dark orange #ff8c00
dark orchid #9932cc
dark red #8b0000
dark salmon #e9967a
dark sea green #8fbc8f
dark slate blue #483d8b
dark slate gray #2f4f4f
dark slate grey #2f4f4f
dark turquoise #00ced1
dark violet #9400d3
deep pink #ff1493
deep sky blue #00bfff
dim gray #696969
dim grey #696969
dodger blue #1e90ff
firebrick #b22222
floral white #fffaf0
forest green #228b22
fuchsia #ff00ff
gainsboro #dcdcdc
ghost white #f8f8ff
gold #ffd700
goldenrod #daa520
gray #808080
green #008000
green yellow #adff2f
grey #808080
honeydew #f0fff0
hot pink #ff69b4
indian red #cd5c5c
indigo #4b0082
ivory #fffff0
khaki #f0e68c
lavender #e6e6fa
lavender blush #fff0f5
lawn green #7cfc00
lemon chiffon #fffacd
light blue #add8e6
light coral #f08080
light cyan #e0ffff
light goldenrod yellow #fafad2
light gray #d3d3d3
light green #90ee90
light grey #d3d3d3
light pink #ffb6c1
light salmon #ffa07a
light sea green #20b2aa
light sky blue #87cefa
light slate gray #778899
light slate grey #778899
light steel blue #b0c4de
light yellow #ffffe0
lime #00ff00
lime green #32cd32
linen #faf0e6
magenta #ff00ff
maroon #800000
medium aquamarine #66cdaa
medium blue #0000cd
medium orchid #ba55d3
medium purple #9370db
medium sea green #3cb371
medium slate blue #7b68ee
medium spring green #00fa9a
medium turquoise #48d1cc
medium violet red #c71585
midnight blue #191970
mint cream #f5fffa
misty rose #ffe4e1
moccasin #ffe4b5
navajo white #ffdead
navy #000080
old lace #fdf5e6
olive #808000
olive drab #6b8e23
orange #ffa500
orange red #ff4500
orchid #da70d6
pale goldenrod #eee8aa
pale green #98fb98
pale turquoise #afeeee
pale violet red #db7093
papaya whip #ffefd5
peach puff #ffdab9
peru #cd853f
pink #ffc0cb
plum #dda0dd
powder blue #b0e0e6
purple #800080
rebecca purple #663399
red #ff0000
rosy brown #bc8f8f
royal blue #4169e1
saddle brown #8b4513
salmon #fa8072
sandy brown #f4a460
sea green #2e8b57
seashell #fff5ee
sienna #a0522d
silver #c0c0c0
sky blue #87ceeb
slate blue #6a5acd
slate gray #708090
slate grey #708090
snow #fffafa
spring green #00ff7f
steel blue #4682b4
tan #d2b48c
teal #008080
thistle #d8bfd8
tomato #ff6347
turquoise #40e0d0
violet #ee82ee
wheat #f5deb3
white #ffffff
white smoke #f5f5f5
yellow #ffff00
yellow green #9acd32
`;

/** Every CSS named colour: { keyword, words, hex }. */
export const NAMES = LIST.trim()
  .split("\n")
  .map((line) => {
    const hex = line.slice(-7);
    const words = line.slice(0, -8);
    return { keyword: words.replaceAll(" ", ""), words, hex };
  });

/** The 16 colour names in HTML 4, taken from the Windows VGA palette. */
export const HTML_COLOURS = new Set([
  "black",
  "silver",
  "gray",
  "white",
  "maroon",
  "red",
  "purple",
  "fuchsia",
  "green",
  "lime",
  "olive",
  "yellow",
  "navy",
  "blue",
  "teal",
  "aqua",
]);

/** Short notes for colours with a story. Keyed by keyword. */
export const NOTES = {
  rebeccapurple:
    "Added to CSS in 2014 in memory of Rebecca Meyer, daughter of the web pioneer Eric Meyer. She died on her sixth birthday; purple was her favourite colour.",
  darkgray:
    "Lighter than plain gray. CSS took gray from HTML (#808080) but dark gray from the X11 window system, where gray was far lighter (#bebebe).",
  gray: "Darker than dark gray: HTML’s gray is #808080, while the X11 names CSS later adopted were built around a lighter gray.",
  green:
    "HTML’s green is only half strength. The full, pure screen green is called lime.",
  lime: "The pure green of a screen’s green subpixel. HTML gave the name green to the half-strength version.",
  orange: "Added in CSS 2.1, the first name beyond HTML’s original sixteen.",
  lightgoldenrodyellow: "The longest colour name in CSS, at twenty letters.",
  tan: "With red, the shortest colour name in CSS.",
  red: "With tan, the shortest colour name in CSS.",
  chartreuse:
    "Named after the French liqueur, which takes its name from the Grande Chartreuse monastery.",
  aqua: "Identical to cyan: one colour, two names.",
  fuchsia: "Identical to magenta: one colour, two names.",
  gainsboro:
    "Nobody is quite sure where this X11 name comes from; a popular guess is the painter Thomas Gainsborough.",
  peru: "Why an X11 colour is named after Peru is one of the small mysteries of computing.",
  indigo:
    "Darker and more violet than many expect: closer to a dye than to the indigo of the rainbow.",
};
