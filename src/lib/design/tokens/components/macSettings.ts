// Measures of the Mac's Settings window (design/v2/mac.css, .qm-settings on). Imported directly, never through the index.

import { space } from "@/lib/design/tokens/foundation";

export const macSettings = {
  // The title and the row of panes, drawn by the system over the top of the page.
  chrome: 88,
  form: { pad: space[20], gap: space[20] },
  group: { radius: 12, labelBottom: space[8], footerTop: space[8], inset: space[12] },
  row: { height: 36, gap: space[8] },
  dot: 7,
  // The arrow's glyph is drawn inside its box, so the box reaches past the row's inset.
  arrow: { glyph: 15, offset: -3 },
  addressWidth: 180,
  list: {
    height: 220,
    pad: space[4],
    padRight: space[14],
    radius: 10,
    rowHeight: 28,
    rowPadX: 7,
    rowRadius: 6,
    barHeight: 24,
    barGlyph: 15,
    countRight: space[10],
  },
  edit: { inset: 3, height: 22, padX: space[4], radius: 5, ringRadius: 8 },
  textView: { height: 84, padX: 11, padY: space[8], radius: 10, ringRadius: 13, lines: 4, buttonTop: space[8] },
} as const;
