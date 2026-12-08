// Canned designs for the Visualise panel. Each is a static SVG coloured only
// through classes that read CSS custom properties (see roles.mjs and the
// "Design paint" section of style.css), so a palette change repaints every
// design by updating a handful of properties on one element.
//
//   f1…f5  fill with --c1 (darkest) … --c5 (lightest)
//   fa     fill with --accent (the most colourful colour)
//   o1…o5  fill with the readable text colour on --c1…--c5; oa on --accent
//   s1…s5  stroke with --c1…--c5; sa with --accent

export const CATEGORIES = [
  "Branding",
  "Typography",
  "Pattern",
  "Illustration",
  "Interface",
];

const svg = (label, viewBox, body) =>
  `<svg viewBox="${viewBox}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

const landing = svg(
  "Landing page",
  "0 0 480 300",
  `<rect class="f5" width="480" height="300"/>
  <rect class="f1" x="24" y="22" width="14" height="14" rx="3"/>
  <text class="f1 bold" x="44" y="34" font-size="12">Studio North</text>
  <text class="f2" x="250" y="33" font-size="9">Work</text>
  <text class="f2" x="285" y="33" font-size="9">About</text>
  <text class="f2" x="324" y="33" font-size="9">Journal</text>
  <rect class="fa" x="384" y="22" width="72" height="18" rx="9"/>
  <text class="oa bold" x="420" y="34" font-size="8" text-anchor="middle">Get in touch</text>
  <text class="f1 display" x="24" y="104" font-size="30">Design that</text>
  <text class="f1 display" x="24" y="138" font-size="30">feels <tspan class="fa">right</tspan>.</text>
  <rect class="f3" x="24" y="156" width="190" height="5" rx="2.5"/>
  <rect class="f3" x="24" y="168" width="160" height="5" rx="2.5"/>
  <rect class="f3" x="24" y="180" width="175" height="5" rx="2.5"/>
  <rect class="f1" x="24" y="204" width="92" height="26" rx="13"/>
  <text class="o1 bold" x="70" y="221" font-size="9" text-anchor="middle">Start a project</text>
  <rect class="s1" x="124" y="204.5" width="78" height="25" rx="12.5" fill="none" stroke-width="1.2"/>
  <text class="f1 bold" x="163" y="221" font-size="9" text-anchor="middle">Our work</text>
  <text class="fa display" x="24" y="272" font-size="18">120+</text>
  <text class="f2" x="24" y="284" font-size="7">projects</text>
  <text class="fa display" x="94" y="272" font-size="18">14</text>
  <text class="f2" x="94" y="284" font-size="7">awards</text>
  <rect class="f2" x="262" y="66" width="90" height="90" rx="45"/>
  <rect class="f1" x="358" y="66" width="98" height="90"/>
  <path class="f4" d="M358 156 L407 66 L456 156 Z"/>
  <rect class="f3" x="262" y="162" width="90" height="98"/>
  <circle class="f5" cx="307" cy="211" r="28"/>
  <path class="fa" d="M358 162 h98 v98 a98 98 0 0 1 -98 -98 Z"/>`,
);

const businessCards = svg(
  "Business cards",
  "0 0 480 300",
  `<rect class="f4" width="480" height="300"/>
  <g transform="rotate(-8 150 120)">
    <rect class="f1" x="40" y="50" width="220" height="130" rx="6"/>
    <circle class="fa" cx="150" cy="105" r="22"/>
    <circle class="f1" cx="150" cy="105" r="10"/>
    <text class="o1 display" x="150" y="152" font-size="16" text-anchor="middle">Fernhill</text>
    <text class="f3" x="150" y="166" font-size="7" text-anchor="middle" letter-spacing="3">CERAMICS</text>
  </g>
  <g transform="rotate(5 330 190)">
    <rect class="f5" x="210" y="120" width="220" height="130" rx="6"/>
    <rect class="f2" x="210" y="120" width="12" height="130" rx="3"/>
    <text class="f1 display" x="240" y="156" font-size="14">Mara Okafor</text>
    <text class="fa bold" x="240" y="170" font-size="7" letter-spacing="1.5">HEAD POTTER</text>
    <rect class="f3" x="240" y="196" width="110" height="4" rx="2"/>
    <rect class="f3" x="240" y="206" width="90" height="4" rx="2"/>
    <rect class="f3" x="240" y="216" width="100" height="4" rx="2"/>
    <circle class="fa" cx="400" cy="150" r="9"/>
  </g>`,
);

const logoTiles = svg(
  "Logo on each colour",
  "0 0 480 300",
  [1, 2, 3, 4, 5, "a"]
    .map((role, i) => {
      const x = 16 + (i % 3) * 152;
      const y = 16 + Math.floor(i / 3) * 142;
      return `<rect class="f${role}" x="${x}" y="${y}" width="144" height="134" rx="4"/>
      <circle class="o${role}" cx="${x + 46}" cy="${y + 67}" r="16" fill-opacity="0.9"/>
      <circle class="f${role}" cx="${x + 52}" cy="${y + 61}" r="9"/>
      <text class="o${role} display" x="${x + 70}" y="${y + 64}" font-size="14">Little</text>
      <text class="o${role} display" x="${x + 70}" y="${y + 80}" font-size="14">Planet</text>`;
    })
    .join(""),
);

const poster = svg(
  "Typographic poster",
  "0 0 480 300",
  `<rect class="f2" width="480" height="300"/>
  <circle class="f1" cx="380" cy="80" r="150"/>
  <text class="f5 display" x="28" y="112" font-size="74" letter-spacing="-3">BOLD</text>
  <text class="fa display" x="28" y="186" font-size="74" letter-spacing="-3">IDEAS</text>
  <text class="f4 display" x="28" y="256" font-size="74" letter-spacing="-3">LAST</text>
  <text class="f5 bold" x="300" y="246" font-size="9" letter-spacing="2">TYPE FESTIVAL</text>
  <text class="f4" x="300" y="262" font-size="9" letter-spacing="2">SYDNEY · 14–16 MAR</text>
  <rect class="fa" x="300" y="226" width="40" height="4"/>`,
);

const quote = svg(
  "Quote card",
  "0 0 480 300",
  `<rect class="f5" width="480" height="300"/>
  <rect class="f4" x="20" y="20" width="440" height="260" rx="10"/>
  <text class="fa display" x="48" y="112" font-size="96">“</text>
  <text class="f1 serif" x="60" y="126" font-size="24">Colour is a power which</text>
  <text class="f1 serif" x="60" y="158" font-size="24">directly influences</text>
  <text class="f1 serif" x="60" y="190" font-size="24">the <tspan class="fa">soul</tspan>.</text>
  <rect class="f2" x="60" y="218" width="24" height="2"/>
  <text class="f2 bold" x="92" y="222" font-size="9" letter-spacing="2">WASSILY KANDINSKY</text>
  <circle class="f3" cx="412" cy="236" r="20"/>
  <circle class="f1" cx="424" cy="226" r="8"/>`,
);

const geometric = (() => {
  const tiles = [];
  const shapes = ["quarter", "circle", "triangle", "stripes", "half", "ring"];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 60;
      const y = row * 60;
      const n = (row * 7 + col * 3) % 5;
      const bg = (n % 5) + 1;
      const fg = ((n + 2) % 5) + 1;
      const shape = shapes[(row * 5 + col * 2) % shapes.length];
      tiles.push(
        `<rect class="f${bg}" x="${x}" y="${y}" width="60" height="60"/>`,
      );
      const paint = (row + col) % 4 === 0 ? "fa" : `f${fg}`;
      if (shape === "quarter")
        tiles.push(
          `<path class="${paint}" d="M${x} ${y} h60 a60 60 0 0 1 -60 60 Z"/>`,
        );
      if (shape === "circle")
        tiles.push(
          `<circle class="${paint}" cx="${x + 30}" cy="${y + 30}" r="20"/>`,
        );
      if (shape === "triangle")
        tiles.push(
          `<path class="${paint}" d="M${x} ${y + 60} L${x + 30} ${y + 8} L${x + 60} ${y + 60} Z"/>`,
        );
      if (shape === "stripes")
        tiles.push(
          [0, 1, 2]
            .map(
              (i) =>
                `<rect class="${paint}" x="${x + 8 + i * 18}" y="${y}" width="8" height="60"/>`,
            )
            .join(""),
        );
      if (shape === "half")
        tiles.push(
          `<path class="${paint}" d="M${x} ${y + 60} a30 30 0 0 1 60 0 Z"/>`,
        );
      if (shape === "ring")
        tiles.push(
          `<circle class="${paint}" cx="${x + 30}" cy="${y + 30}" r="24"/><circle class="f${bg}" cx="${x + 30}" cy="${y + 30}" r="12"/>`,
        );
    }
  }
  return svg("Geometric pattern", "0 0 480 300", tiles.join(""));
})();

const waves = (() => {
  const layers = [5, 4, 3, 2, 1].map((role, i) => {
    const y = 40 + i * 52;
    const d = `M0 ${y} C 80 ${y - 40}, 160 ${y + 40}, 240 ${y} S 400 ${y - 40}, 480 ${y} V300 H0 Z`;
    return `<path class="f${role}" d="${d}"/>`;
  });
  const dots = Array.from({ length: 12 }, (_, i) => {
    const x = 30 + i * 38;
    const y = 30 + ((i * 37) % 60);
    return `<circle class="fa" cx="${x}" cy="${y}" r="${2 + (i % 3)}"/>`;
  });
  return svg(
    "Wave pattern",
    "0 0 480 300",
    `<rect class="f5" width="480" height="300"/>${layers.join("")}${dots.join("")}`,
  );
})();

const landscape = svg(
  "Landscape illustration",
  "0 0 480 300",
  `<rect class="f5" width="480" height="300"/>
  <circle class="fa" cx="350" cy="96" r="42"/>
  <path class="f4" d="M0 190 L90 110 L160 170 L250 80 L360 180 L420 130 L480 170 V300 H0 Z"/>
  <path class="f3" d="M0 220 L70 180 L150 230 L260 150 L340 220 L420 190 L480 215 V300 H0 Z"/>
  <path class="f2" d="M0 250 C 120 220, 200 270, 300 245 S 420 230, 480 250 V300 H0 Z"/>
  <path class="f1" d="M0 280 C 100 262, 220 292, 340 272 S 440 270, 480 280 V300 H0 Z"/>
  ${[60, 90, 410, 440]
    .map(
      (x, i) =>
        `<path class="f1" d="M${x} ${262 - (i % 2) * 6} l12 -40 l12 40 Z"/><rect class="f1" x="${x + 10}" y="${262 - (i % 2) * 6}" width="4" height="10"/>`,
    )
    .join("")}
  <path class="s1" d="M180 70 q8 -8 16 0 q8 -8 16 0" fill="none" stroke-width="2.5" stroke-linecap="round"/>
  <path class="s2" d="M220 100 q6 -6 12 0 q6 -6 12 0" fill="none" stroke-width="2" stroke-linecap="round"/>`,
);

const still = svg(
  "Still life illustration",
  "0 0 480 300",
  `<rect class="f4" width="480" height="300"/>
  <rect class="f3" y="210" width="480" height="90"/>
  <rect class="f5" x="300" y="40" width="130" height="150" rx="4"/>
  <circle class="fa" cx="365" cy="100" r="28"/>
  <path class="f2" d="M300 190 L350 130 L390 170 L430 140 V190 Z"/>
  <path class="f1" d="M80 210 C 70 150, 100 120, 110 100 L150 100 C 160 120, 190 150, 180 210 Z"/>
  <rect class="f1" x="105" y="84" width="50" height="18" rx="4"/>
  <path class="s2" d="M100 150 h60" stroke-width="5"/>
  <path class="f2" d="M210 210 a40 40 0 0 1 80 0 Z"/>
  <circle class="fa" cx="236" cy="190" r="16"/>
  <circle class="f5" cx="262" cy="196" r="12"/>
  <path class="s1" d="M130 84 C 125 50, 90 40, 70 30 M130 84 C 140 50, 170 40, 200 34" fill="none" stroke-width="3"/>
  <circle class="f5" cx="70" cy="30" r="10"/><circle class="fa" cx="200" cy="34" r="10"/>
  <circle class="f3" cx="110" cy="40" r="8"/>`,
);

const mobile = svg(
  "Mobile app",
  "0 0 480 300",
  `<rect class="f4" width="480" height="300"/>
  ${[0, 1]
    .map((n) => {
      const x = 90 + n * 160;
      const dark = n === 1;
      const bg = dark ? "f1" : "f5";
      const ink = dark ? "f5" : "f1";
      const card = dark ? "f2" : "f4";
      return `<rect class="f1" x="${x - 6}" y="14" width="152" height="300" rx="24"/>
      <rect class="${bg}" x="${x}" y="20" width="140" height="290" rx="19"/>
      <text class="${ink} display" x="${x + 14}" y="58" font-size="15">Good morning</text>
      <text class="f3" x="${x + 14}" y="72" font-size="8">Three habits today</text>
      <rect class="fa" x="${x + 14}" y="86" width="112" height="70" rx="12"/>
      <text class="oa bold" x="${x + 26}" y="108" font-size="9">Daily goal</text>
      <text class="oa display" x="${x + 26}" y="138" font-size="22">72%</text>
      <circle class="oa" cx="${x + 104}" cy="121" r="15" fill-opacity="0.25"/>
      ${[0, 1, 2]
        .map(
          (
            i,
          ) => `<rect class="${card}" x="${x + 14}" y="${168 + i * 34}" width="112" height="26" rx="8"/>
        <circle class="${i === 0 ? "fa" : "f3"}" cx="${x + 28}" cy="${181 + i * 34}" r="6"/>
        <rect class="${ink}" x="${x + 42}" y="${178 + i * 34}" width="${60 - i * 10}" height="5" rx="2.5"/>`,
        )
        .join("")}`;
    })
    .join("")}`,
);

const dashboard = (() => {
  const bars = [0.45, 0.7, 0.55, 0.9, 0.65, 0.8, 0.5];
  return svg(
    "Dashboard",
    "0 0 480 300",
    `<rect class="f5" width="480" height="300"/>
    <rect class="f1" width="86" height="300"/>
    <rect class="fa" x="18" y="22" width="18" height="18" rx="5"/>
    ${[0, 1, 2, 3, 4]
      .map(
        (i) =>
          `<rect class="${i === 1 ? "f2" : "f1"}" x="10" y="${64 + i * 28}" width="66" height="22" rx="6"/><rect class="o1" x="20" y="${73 + i * 28}" width="${36 - (i % 2) * 8}" height="4" rx="2" fill-opacity="${i === 1 ? 1 : 0.6}"/>`,
      )
      .join("")}
    <text class="f1 display" x="104" y="42" font-size="16">Overview</text>
    ${[0, 1, 2]
      .map(
        (
          i,
        ) => `<rect class="${["f4", "f3", "fa"][i]}" x="${104 + i * 124}" y="58" width="114" height="62" rx="10"/>
      <text class="${["o4", "o3", "oa"][i]}" x="${116 + i * 124}" y="80" font-size="8">${["Visitors", "Sales", "Growth"][i]}</text>
      <text class="${["o4", "o3", "oa"][i]} display" x="${116 + i * 124}" y="106" font-size="18">${["8.2k", "$14k", "+12%"][i]}</text>`,
      )
      .join("")}
    <rect class="f4" x="104" y="134" width="238" height="148" rx="10"/>
    ${bars
      .map((v, i) => {
        const h = v * 104;
        return `<rect class="${i === 3 ? "fa" : "f2"}" x="${122 + i * 30}" y="${266 - h}" width="18" height="${h}" rx="4"/>`;
      })
      .join("")}
    <rect class="f4" x="352" y="134" width="110" height="148" rx="10"/>
    <circle class="f3" cx="407" cy="200" r="36"/>
    <path class="fa" d="M407 164 A36 36 0 0 1 441 212 L407 200 Z"/>
    <path class="f1" d="M441 212 A36 36 0 0 1 380 224 L407 200 Z"/>
    <circle class="f4" cx="407" cy="200" r="18"/>
    <rect class="f2" x="372" y="252" width="70" height="5" rx="2.5"/>`,
  );
})();

export const DESIGNS = [
  { id: "landing", label: "Landing page", category: "Interface", svg: landing },
  {
    id: "dashboard",
    label: "Dashboard",
    category: "Interface",
    svg: dashboard,
  },
  { id: "mobile", label: "Mobile app", category: "Interface", svg: mobile },
  {
    id: "cards",
    label: "Business cards",
    category: "Branding",
    svg: businessCards,
  },
  {
    id: "logos",
    label: "Logo on each colour",
    category: "Branding",
    svg: logoTiles,
  },
  {
    id: "poster",
    label: "Typographic poster",
    category: "Typography",
    svg: poster,
  },
  { id: "quote", label: "Quote card", category: "Typography", svg: quote },
  {
    id: "geometric",
    label: "Geometric pattern",
    category: "Pattern",
    svg: geometric,
  },
  { id: "waves", label: "Wave pattern", category: "Pattern", svg: waves },
  {
    id: "landscape",
    label: "Landscape",
    category: "Illustration",
    svg: landscape,
  },
  { id: "still", label: "Still life", category: "Illustration", svg: still },
];
