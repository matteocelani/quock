// Measures of the thread's own Mac parts (design/v2/mac.css). Imported directly, as mac.ts is. What the iPhone draws too
// keeps its Mac values beside the iPhone's, in conversation.ts and type.ts.

import { iconSize, space } from "@/lib/design/tokens/foundation";

// The Mac's type ramp as numbers, for text that grows with the reading size: a class cannot be multiplied.
export const macReadingType = {
  largeTitle: { fontSize: 26, lineHeight: 32 },
  title1: { fontSize: 22, lineHeight: 26 },
  title2: { fontSize: 17, lineHeight: 22 },
  title3: { fontSize: 15, lineHeight: 20 },
  headline: { fontSize: 13, lineHeight: 16 },
  body: { fontSize: 13, lineHeight: 16 },
  reply: { fontSize: 14, lineHeight: 21 },
  callout: { fontSize: 12, lineHeight: 15 },
  subhead: { fontSize: 11, lineHeight: 14 },
  footnote: { fontSize: 11, lineHeight: 14 },
  caption1: { fontSize: 11, lineHeight: 14 },
  caption2: { fontSize: 10, lineHeight: 13 },
} as const;

export const macThread = {
  // How much of the text's growth a bubble's and a code block's box take, and the gap between turns.
  boxGrowth: 0.5,
  turnGrowth: 2 / 7,
  bubbleLineHeight: 20,
  editRing: 2,
  metaGap: 5,
  // What a page turn leaves in sight of the page before.
  pageOverlap: 40,
  noteLinkBefore: 7,
  glyph: 13,
  // The row hangs in the gap after its turn: its margins give back all the height it takes.
  actions: {
    height: 24,
    gap: space[2],
    reply: { marginTop: -8, marginBottom: -26, marginLeft: -6 },
    // "5 sources" takes a line of its own, which the icons beside it may not make taller.
    withSources: { marginVertical: -4.5, marginLeft: 0 },
    user: { marginTop: 2, marginBottom: -26, marginRight: -6 },
    sourcesAfter: 4,
    infoAfter: 6,
    // Each arrow's box reaches 7 past its glyph: these bring the glyphs where the frame has them.
    pager: { glyph: iconSize.xs, side: -1, labelSide: -2 },
    // UIKit skips a view under 0.01 when it looks for what VoiceOver and Full Keyboard Access can reach.
    hidden: 0.011,
  },
  interrupted: { gap: space[8], buttonBefore: 4 },
  sources: { gap: 13, width: 340, maxHeight: 400, pad: 6, rowHeight: 44, rowPad: 10, rowRadius: 10, textGap: 1 },
  thinking: { chevron: 10, brain: iconSize.sm, dot: 4, dotGap: 2 },
  steps: {
    gap: 7,
    mark: 14,
    lineHeight: 18,
    check: 11,
    dot: 7,
    rail: 1,
    railMin: 8,
    headGap: 6,
    chevron: 9,
    textGap: space[4],
    textTop: 2,
    textBottom: 10,
    between: 2,
  },
  code: { radius: 10, headHeight: 28, pad: 12, lineHeight: 18, copyGlyph: 11, copyGap: space[4], selectionReach: 8 },
  table: { column: 128, lineHeight: 18, glyphWidth: 7 },
  attachments: {
    gap: 6,
    imageGap: space[8],
    imageSide: 160,
    imageRadius: 10,
  },
} as const;
