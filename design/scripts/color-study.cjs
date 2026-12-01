// Writes design/v2/90-color-study.html, the Pantone 2027 (Aqua Splash) color study: Pantone data sampled from
// pantone.com on 1 Dec 2026, an aqua scale with WCAG 2 contrast, the tokens before and after, and screens copied with
// <kit-screen> in three directions (Before, A Signature, B Tint) for Light and Dark. Run: node design/scripts/color-study.cjs
// The output is not run through Prettier: line breaks inside text change how the importer measures it.
const fs = require("node:fs");
const lin = (c) => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const Lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  return (
    0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  );
};
const cr = (a, b) => {
  const x = Lum(a),
    y = Lum(b);
  return ((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2);
};
const ink = (h) => (Lum(h) > 0.36 ? "#000000" : "#FFFFFF");
const AQUA = "#85CED1";
const T = (s, size, weight, extra = "") =>
  `<span style="font-family: Inter, sans-serif; font-size: ${size}px; line-height: ${Math.round(size * 1.3)}px; font-weight: ${weight}; color: var(--q-label)${extra ? "; " + extra : ""}">${s}</span>`;
const T2 = (s, size, weight = 400, extra = "") =>
  `<span style="font-family: Inter, sans-serif; font-size: ${size}px; line-height: ${Math.round(size * 1.35)}px; font-weight: ${weight}; color: var(--q-label-2)${extra ? "; " + extra : ""}">${s}</span>`;
const card = (id, inner, extra = "") =>
  `<div id="${id}" style="background: var(--q-surface); border-radius: 40px; padding: 64px; gap: 40px; width: 2692px${extra ? "; " + extra : ""}">${inner}</div>`;
const chip = (hex, name, code, w = 150, h = 110) =>
  `<div id="${name}" style="width: ${w}px; gap: 8px"><div style="width: ${w}px; height: ${h}px; border-radius: 18px; background: ${hex}; border: 1px solid rgba(0,0,0,0.06)"></div><div style="gap: 2px">${T(name, 15, 600)}${T2(code + " · " + hex, 13)}</div></div>`;
const row = (inner, gap = 24, extra = "") =>
  `<div class="flex-row" style="gap: ${gap}px; align-items: flex-start${extra ? "; " + extra : ""}">${inner}</div>`;
const col = (inner, gap = 12, extra = "") =>
  `<div style="gap: ${gap}px${extra ? "; " + extra : ""}">${inner}</div>`;

// 1. Pantone
const harmonies = [
  [
    "Analogous",
    [
      ["#89A5CC", "Frozen Fjord", "15-3917 TCX"],
      [AQUA, "Aqua Splash", "14-4812 TCX"],
      ["#81C3B5", "Holiday", "14-5413 TCX"],
    ],
  ],
  [
    "Complementary",
    [
      [AQUA, "Aqua Splash", "14-4812 TCX"],
      ["#D1848A", "Mauveglow", "16-1617 TCX"],
    ],
  ],
  [
    "Monochromatic",
    [
      ["#F4F9FF", "Bright White", "11-0601 TCX"],
      [AQUA, "Aqua Splash", "14-4812 TCX"],
      ["#358083", "Green-Blue Slate", "17-5117 TCX"],
    ],
  ],
];
const palettes = [
  [
    "Surf & Turf",
    "sea glass, sage and sand: the closest to Quock",
    [
      ["#B4C69C", "Foam Green"],
      ["#B3C8C1", "Surf Spray"],
      [AQUA, "Aqua Splash"],
      ["#5586A4", "Niagara"],
      ["#E6DAC4", "Seed Pearl"],
      ["#EBD0BB", "Sun Kiss"],
      ["#C1A58D", "Cuban Sand"],
      ["#9B969A", "Dolphin"],
    ],
  ],
  [
    "A Place in Space",
    "night blues and berry (Pantone’s image repeats the Surf & Turf labels, so colors only)",
    [
      [AQUA, "Aqua Splash"],
      ["#2A4C7C", ""],
      ["#AAAAC4", ""],
      ["#75849B", ""],
      ["#74606B", ""],
      ["#934E87", ""],
      ["#D28FB0", ""],
      ["#C6174E", ""],
    ],
  ],
  [
    "A Treasured Medley",
    "chartreuse, coral and bronze",
    [
      [AQUA, "Aqua Splash"],
      ["#9CB53F", "Macaw Green"],
      ["#D5D616", "Sulphur Spring"],
      ["#9B803B", "Amber Green"],
      ["#A086AB", "Rhapsody"],
      ["#FAA181", "Coral Reef"],
      ["#D39C42", "Mineral Yellow"],
      ["#825E2E", "Bronze Brown"],
    ],
  ],
  [
    "Destinations",
    "spice, earth and deep sea",
    [
      ["#977C61", "Tiger’s Eye"],
      ["#AD6C2A", "Sudan Brown"],
      ["#BA5B3F", "Spice Route"],
      ["#782A38", "Tibetan Red"],
      ["#C9C4C1", "Temple Gray"],
      [AQUA, "Aqua Splash"],
      ["#296C97", "Sea of Belize"],
      ["#B0AF5F", "Palm"],
    ],
  ],
  [
    "Birds of a Feather",
    "metallic TPM shades, mid tone shown",
    [
      ["#B9AD9F", "Feather Gray"],
      [AQUA, "Aqua Splash"],
      ["#4E8FA8", "Polished Turquoise"],
      ["#3F55B5", "Diode Blue"],
      ["#BB9212", "Gold Flake"],
      ["#5FA683", "Celtic Glow"],
      ["#7A9A8A", "Amphibious"],
      ["#9A8B50", "Willow"],
    ],
  ],
  [
    "Pool Party",
    "full-saturation summer",
    [
      ["#EEE236", "Summer Sun"],
      ["#FF741F", "Vibrant Orange"],
      ["#CF5C79", "Fruit Dove"],
      ["#BD152C", "Racing Red"],
      ["#7FC843", "Jasmine Green"],
      [AQUA, "Aqua Splash"],
      ["#5F6CB0", "Baja Blue"],
      ["#793477", "Sparkling Grape"],
    ],
  ],
];
const pal = palettes
  .map(([n, d, sw]) =>
    col(
      row(T(n, 22, 700) + T2(d, 17), 16, "align-items: center") +
        row(
          sw
            .map(
              ([h, nm]) =>
                `<div style="width: 140px; gap: 6px"><div style="width: 140px; height: 64px; border-radius: 12px; background: ${h}; border: 1px solid rgba(0,0,0,0.06)"></div>${T2((nm ? nm + " · " : "") + h, 12)}</div>`,
            )
            .join(""),
          10,
        ),
      12,
    ),
  )
  .join("");
const pantone = card(
  "Pantone 2027 · Aqua Splash",
  row(
    `<div style="width: 360px; gap: 0; border-radius: 24px; overflow: hidden; border: 1px solid rgba(0,0,0,0.08)"><div style="width: 360px; height: 360px; background: ${AQUA}"></div><div style="padding: 20px 24px; gap: 2px; background: #FFFFFF">${T("PANTONE®", 22, 800, "color: #000000")}${T("14-4812 TCX", 18, 400, "color: #000000")}${T("Aqua Splash", 18, 700, "color: #000000")}</div></div>` +
      col(
        T(
          "Color study · Pantone Color of the Year 2027",
          56,
          800,
          "letter-spacing: -1px",
        ) +
          T2(
            "Aqua Splash, PANTONE 14-4812 TCX. sRGB #85CED1 (TCX) · #85D0D1 (TPG) · chip on pantone.com samples #87CED2. OKLCH 0.805 0.073 199: a light, low-chroma aquamarine.",
            22,
          ) +
          T2(
            "Pantone’s story: technology meets nature and wellbeing; clarity, renewal and focus in a digital world. Everything below is sampled from pantone.com (color finder and the six official palettes, 1 Dec 2026).",
            22,
          ) +
          row(
            harmonies
              .map(([n, list]) =>
                col(
                  T(n, 20, 700) +
                    row(
                      list
                        .map(([h, nm, c]) => chip(h, nm, c, 150, 96))
                        .join(""),
                      12,
                    ),
                  12,
                ),
              )
              .join(""),
            56,
            "margin-top: 16px",
          ),
        20,
        "width: 2200px",
      ),
    48,
  ) +
    `<div style="height: 1px; background: var(--q-sep)"></div>` +
    T("The six official palettes", 30, 800) +
    pal,
);

// 2. Scale
const scale = [
  ["50", "#EAFBFB"],
  ["100", "#D7F6F7"],
  ["200", "#B6E9EB"],
  ["300 · Pantone", "#85CED1"],
  ["400", "#54B6BA"],
  ["500", "#219BA0"],
  ["600", "#007A7E"],
  ["700", "#006265"],
  ["800", "#004B4E"],
  ["900", "#023537"],
  ["950", "#021F21"],
];
const scaleCard = card(
  "Aqua scale",
  T(
    "Aqua scale · hue 199 locked, built around the Pantone (step 300)",
    36,
    800,
  ) +
    T2(
      "Contrast ratios (WCAG 2): text needs 4.5, controls and large text 3. The Pantone itself reads 1.8 on white and 11.8 on black, so it carries text only in Dark.",
      20,
    ) +
    row(
      scale
        .map(
          ([s, h]) =>
            `<div id="Aqua ${s}" style="width: 222px; gap: 10px"><div style="width: 222px; height: 140px; border-radius: 20px; background: ${h}; border: 1px solid rgba(0,0,0,0.06); padding: 14px; justify-content: flex-end"><span style="font-family: Inter, sans-serif; font-size: 18px; font-weight: 700; color: ${ink(h)}">${s}</span></div>${T(h, 16, 600)}${T2("on white " + cr(h, "#FFFFFF") + " · on #F2F2F7 " + cr(h, "#F2F2F7"), 13)}${T2("on black " + cr(h, "#000000") + " · on #1C1C1E " + cr(h, "#1C1C1E"), 13)}</div>`,
        )
        .join(""),
      20,
    ),
);

// 3. Tokens table
const cell = (hex, note, bg) =>
  `<div class="flex-row" style="width: 330px; gap: 12px; align-items: center"><div style="width: 56px; height: 56px; border-radius: 14px; background: ${hex}; border: 1px solid rgba(0,0,0,0.08)"></div><div style="gap: 2px; flex: 1">${T(hex, 16, 600)}${T2(note, 13)}</div></div>`;
const tokens = [
  [
    "primary",
    "buttons, links, Search pill, selection",
    ["#0088FF", "3.52 on white"],
    ["#0088FF", "unchanged"],
    ["#007A7E", "5.14 on white · 4.61 on #F2F2F7"],
    ["#0091FF", "5.26 on #1C1C1E"],
    ["#0091FF", "unchanged"],
    ["#85CED1", "9.52 on #1C1C1E · the Pantone"],
  ],
  [
    "primary-foreground",
    "label on a primary fill",
    ["#FFFFFF", "3.52 on blue"],
    ["#FFFFFF", "unchanged"],
    ["#FFFFFF", "5.14 on deep aqua"],
    ["#FFFFFF", "3.23 on blue"],
    ["#FFFFFF", "unchanged"],
    ["#021F21", "9.62 on the Pantone"],
  ],
  [
    "ring",
    "focus ring",
    ["#0088FF", ""],
    ["#0088FF", "unchanged"],
    ["#007A7E", ""],
    ["#0091FF", ""],
    ["#0091FF", "unchanged"],
    ["#85CED1", ""],
  ],
  [
    "signature · new",
    "bear aura, onboarding glow, app icon light",
    ["#FF8D28", "today a warm orange glow"],
    ["#85CED1", "glow, 10 rings at 4.5%"],
    ["#85CED1", "glow, 10 rings at 4.5%"],
    ["#FF9230", "warm orange glow"],
    ["#85CED1", "glow, 10 rings at 3.5%"],
    ["#85CED1", "glow, 10 rings at 3.5%"],
  ],
  [
    "live · new",
    "the thinking step in progress",
    ["#3C3C43", "label-secondary 60%"],
    ["#219BA0", "3.35 on white (UI)"],
    ["#219BA0", "3.35 on white (UI)"],
    ["#EBEBF5", "label-secondary 70%"],
    ["#85CED1", "9.52 on #1C1C1E"],
    ["#85CED1", "9.52 on #1C1C1E"],
  ],
  [
    "signature-soft · new",
    "optional tinted surface (not used on controls)",
    ["—", ""],
    ["#EBF7F8", "16% · deep aqua 4.70 on it"],
    ["#EBF7F8", "16% · deep aqua 4.70 on it"],
    ["—", ""],
    ["#2D383B", "16% · aqua 6.75 on it"],
    ["#2D383B", "16% · aqua 6.75 on it"],
  ],
  [
    "kept Apple",
    "toggle on, destructive, warning, labels, grays, glass",
    ["#34C759", "green · red #FF383C"],
    ["#34C759", "unchanged"],
    ["#34C759", "unchanged"],
    ["#30D158", "green · red #FF4245"],
    ["#30D158", "unchanged"],
    ["#30D158", "unchanged"],
  ],
];
const head = [
  "Token",
  "Before · Light",
  "A Signature · Light",
  "B Tint · Light",
  "Before · Dark",
  "A Signature · Dark",
  "B Tint · Dark",
];
const tRow = (cells, isHead) =>
  `<div class="flex-row" style="gap: 24px; align-items: center; padding: 16px 0; border-bottom-width: 1px; border-bottom-color: var(--q-sep)">${cells}</div>`;
const tableCard = card(
  "Tokens · before and after",
  T("Tokens · before → after", 36, 800) +
    T2(
      "Two directions. A keeps Apple blue for everything you can tap and adds Aqua as a signature for the moments the app is alive. B replaces blue with a deep aqua in Light (close to Pantone’s own Green-Blue Slate, darkened to pass on #F2F2F7) and the Pantone itself in Dark.",
      20,
    ) +
    col(
      tRow(
        head
          .map(
            (h, i) =>
              `<div style="width: ${i ? 330 : 300}px">${T(h, 18, 700)}</div>`,
          )
          .join(""),
      ) +
        tokens
          .map(([n, d, ...v]) =>
            tRow(
              `<div style="width: 300px; gap: 2px">${T(n, 18, 700)}${T2(d, 13)}</div>` +
                v
                  .map(([h, note]) =>
                    h === "—"
                      ? `<div style="width: 330px">${T2("—", 16)}</div>`
                      : cell(h, note),
                  )
                  .join(""),
            ),
          )
          .join(""),
      0,
    ),
);

// 4. Screens
// The screens now carry A (the chosen direction), so Before switches the signature off (the onboarding glow goes back to
// its old warm orange) and B only swaps the primary.
const OFF =
  "--color-signature: rgba(0,0,0,0); --q-live: var(--color-label-secondary)";
const V = {
  "Before · Light": { vars: OFF, glow: "#FF8D28" },
  "A Signature · Light": { vars: "" },
  "B Tint · Light": {
    vars: "--color-primary: #007A7E; --color-primary-foreground: #FFFFFF; --color-ring: #007A7E",
  },
  "Before · Dark": { vars: OFF, glow: "#FF9230" },
  "A Signature · Dark": { vars: "" },
  "B Tint · Dark": {
    vars: "--color-primary: #85CED1; --color-primary-foreground: #021F21; --color-ring: #85CED1",
  },
};
const screens = [
  ["10-home.html", "Home · empty", false],
  ["20-conversation.html", "Conversation · thinking live", false],
  ["30-model.html", "Model · cloud · in use and recents", false],
  ["05-onboarding.html", "Onboarding · login", true],
];
const screenRows = screens
  .map(([f, id, hasGlow]) =>
    col(
      T(id, 28, 700) +
        row(
          Object.entries(V)
            .map(([label, v]) => {
              const vars =
                hasGlow && v.glow
                  ? `${v.vars}; --color-signature: ${v.glow}`
                  : v.vars;
              return `<kit-screen src="${f}#${id}" label="${label}" vars="${vars}"></kit-screen>`;
            })
            .join(""),
          40,
        ),
      20,
    ),
  )
  .join("");
const screensCard =
  `<div id="Screens · before and after" style="gap: 56px; width: 2692px">` +
  row(
    Object.keys(V)
      .map(
        (l) =>
          `<div style="width: 402px; gap: 4px">${T(l, 24, 800)}${/^A /.test(l) ? T2("Chosen · Dec 2026", 16, 600) : ""}</div>`,
      )
      .join(""),
    40,
  ) +
  screenRows +
  `</div>`;

// 5. Rules
const rule = (t, b) => col(T(t, 20, 700) + T2(b, 17), 6, "width: 820px");
const rules = card(
  "Where Aqua lives",
  T("Rules that keep it fresh in 2028", 36, 800) +
    row(
      col(
        rule(
          "Light, not paint",
          "Aqua shows up as glow and as the live step; never as a large flat fill on white, never as an aqua user bubble.",
        ) +
          rule(
            "Never as text in Light",
            "The Pantone is 1.8:1 on white. Light text and fills use step 600 (#007A7E); step 500 only for non-text marks.",
          ) +
          rule(
            "Pantone verbatim in Dark",
            "On black it reads 11.8:1, so Dark is where the 2027 color shows itself as it is.",
          ),
        28,
      ) +
        col(
          rule(
            "Apple stays Apple",
            "Toggles stay green, destructive stays red, warnings orange, labels, grays, separators and Liquid Glass untouched; neutrals are not tinted.",
          ) +
            rule(
              "Keep a second cue",
              "Aqua vs green collapses under tritanopia and deep aqua vs red under protanopia: selection keeps its check, destructive keeps its icon.",
            ) +
            rule(
              "One token, easy to retune",
              "The signature is one variable feeding a few places, so in 2028 it can move without touching a single control.",
            ),
          28,
        ) +
        col(
          rule(
            "Warm counter-note, sparingly",
            "Pantone pairs Aqua with Sun Kiss #EBD0BB and Coral Reef #FAA181; a peach far stop on the hero glow only, never on controls.",
          ) +
            rule(
              "Avoid look-alikes",
              "Perplexity is teal #20808D and wellness apps live in pastel aqua; the bear, the neutrals and glow-not-fill keep Quock its own.",
            ) +
            rule(
              "Decision · A",
              "The maintainer chose A (Dec 2026): the tokens signature and signature-ink are in colors.cjs and on every screen. B stays here as the option if Aqua ever moves onto controls.",
            ),
          28,
        ),
      56,
    ),
);

const html = `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Color study · Pantone 2027 Aqua Splash</title></head>
  <!-- Generated by design/scripts/color-study.cjs: edit the script, not this file. -->
  <body>
    <div class="q" id="Color study" style="gap: 80px; padding: 80px; background: var(--color-gray6)">
${[pantone, scaleCard, tableCard, screensCard, rules].join("\n")}
    </div>
  </body>
</html>
`;
fs.writeFileSync(
  require("node:path").resolve(module.path, "../v2/90-color-study.html"),
  html,
);
