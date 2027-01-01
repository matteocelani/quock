import { forMac } from "@/lib/design/tokens/forMac";
import { iconSize, space, strokeWidth } from "@/lib/design/tokens/foundation";

export const thread = forMac({
  topGap: 12,
  // On a table the thread fades out over this much before the fold, instead of being cut by it.
  tableFade: 40,
  turnGap: 18,
  userActionsGap: 4,
  partGap: 12,
  attachmentsGap: 10,
  showMoreGap: 6,
  // The rows' own `px-4` under the 14px rem; the reading column grows by it so their content lands on the column.
  rowPad: 14,
}, { topGap: 24, turnGap: 28, userActionsGap: 2, partGap: 10, attachmentsGap: 8 });

export const userBubble = forMac({
  maxWidth: 300,
  radius: 22,
  padX: 16,
  padY: 11,
  // The edit ring takes existing padding so the bubble does not grow.
  editRing: 2,
}, { maxWidth: 460, radius: 16, padX: 12, padY: 8 });

// Pulled out so each glyph meets the text edge.
export const messageActions = {
  boxWidth: 36,
  boxHeight: 32,
  icon: iconSize.lg,
  hitSlop: { top: 6, bottom: 6, left: 4, right: 4 },
  gap: 2,
  pull: -9,
  stroke: 1.75,
  labelGap: 8,
  ax: { boxWidth: 52, boxHeight: 48, icon: 26, gap: 10 },
} as const;

export const versionPager = {
  buttonWidth: 30,
  height: 34,
  icon: 15,
  offsetLeft: -8,
  // Pulls the pager in so it costs the thread no extra height.
  offsetVertical: -6,
} as const;

export const branchBanner = forMac({
  height: 30,
  // drawn off the space scale
  gap: 5,
  icon: iconSize.sm,
}, { height: 15 });

// A failed reply's card (q-notice with actions); ListRow's notice row shares its body.
export const notice = forMac({
  radius: 18,
  iconCircle: 32,
  actionInset: 42,
  body: {
    padY: 12,
    padLeft: 14,
    padRight: 12,
    gap: 12,
    glyphGap: 10,
    // Centres the text's first line on the glyph disc.
    textTop: 6,
    textGap: 2,
    actionGap: 8,
    glyph: 17,
  },
}, {
  radius: 12,
  iconCircle: 20,
  actionInset: 30,
  body: { textTop: 2, padRight: 14, glyph: 16 },
});

export const thinkingPill = forMac({ height: 30, padLeft: 10, padRight: 12, gap: 6, icon: 15 }, { height: 20, padLeft: 0, padRight: 0, gap: 5, icon: 13 });

export const replyStatus = {
  // drawn off the space scale
  gap: 5.25,
} as const;

export const thinkingSteps = forMac({
  indent: 8,
  mark: 20,
  markGap: 12,
  rail: 1.5,
  railTop: 4,
  titleHeight: 20,
  stepGap: 14,
  bodyTop: 4,
  bodyGap: 6,
  bodyLineHeight: 19,
  rise: 8,
  stagger: 40,
  titleGap: 6,
  // The open body starts under the pill and ends above the answer.
  openTop: 12,
  openBottom: 4,
  checkIcon: iconSize.xs,
  checkStroke: 2.8,
  chevron: 13,
}, { indent: 15, bodyLineHeight: 18, openTop: 8 });

// Plain reasoning sits under a hairline that starts below the brain.
export const reasoningRule = forMac({
  marginLeft: 17,
  paddingLeft: 13,
  // drawn off the space scale
  paragraphGap: 9,
  padY: 2,
}, { marginLeft: 6, paddingLeft: 12 });

export const codeBlock = {
  radius: 18,
  headPadLeft: 14,
  headPadRight: 12,
  headPadY: 8,
  copyHeight: 24,
  // drawn off the space scale
  copyGap: 5,
  copyIcon: iconSize.sm,
  bodyPadX: 14,
  bodyPadY: 12,
  lineHeight: 19,
  fadeWidth: 64,
  ax: {
    fontSize: 22,
    lineHeight: 32,
    bodyPadX: 16,
    headPadLeft: 16,
    headPadRight: 14,
    headPadY: 10,
  },
} as const;

export const markdownQuote = { barWidth: 3, gap: 12 } as const;

// The gaps stay literal steps of the space scale, because HStack's `gap` takes only those.
export const markdownList = forMac({ dotSize: 5, dotTop: 10, dotGap: 10, numberGap: 6 }, { dotSize: 4, dotTop: 9, dotGap: 9 });

// The frame's 0.5pt rules read lighter than the 1px hairline.
export const markdownTable = forMac({
  radius: 14,
  padX: 12,
  padY: 8,
  fadeWidth: 44,
  rule: 0.5,
}, { radius: 10, padX: 10, padY: 6 });

export const sourceChip = forMac({
  height: 30,
  padLeft: 8,
  padRight: 10,
  moreInset: 9,
  gap: 4,
  icon: 13,
}, { height: 24, icon: 12 });

export const searchHit = forMac({
  // Reading margin less the bleed past the text.
  insetX: 6,
  padY: 8,
  radius: 14,
  bleedX: 10,
  // Keeps the question that led to the hit in view above it.
  contextAbove: 142,
}, { radius: 10, padY: 6 });

// The quiet line under a reply that saved or forgot a fact.
export const memoryNote = forMac({ minHeight: 24, linkGap: space[6] }, { minHeight: 20 });

export const sourcesRow = { gap: 6 } as const;

// The site tile (.q-logo-md) is larger than a settings icon tile.
export const sourcesSheet = {
  logoSize: 36,
  logoRadius: 11,
  logoStroke: strokeWidth.row,
  listPadBottom: 34,
} as const;
