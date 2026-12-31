import { iconSize, space, strokeWidth } from "@/lib/design/tokens/foundation";

export const thread = {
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
} as const;

export const userBubble = {
  maxWidth: 300,
  radius: 22,
  padX: 16,
  padY: 11,
  // The edit ring takes existing padding so the bubble does not grow.
  editRing: 2,
} as const;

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

export const branchBanner = {
  height: 30,
  // drawn off the space scale
  gap: 5,
  icon: iconSize.sm,
} as const;

// A failed reply's card (q-notice with actions); ListRow's notice row shares its body.
export const notice = {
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
} as const;

export const thinkingPill = { height: 30, padLeft: 10, padRight: 12, gap: 6, icon: 15 } as const;

export const replyStatus = {
  // drawn off the space scale
  gap: 5.25,
} as const;

export const thinkingSteps = {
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
} as const;

// Plain reasoning sits under a hairline that starts below the brain.
export const reasoningRule = {
  marginLeft: 17,
  paddingLeft: 13,
  // drawn off the space scale
  paragraphGap: 9,
  padY: 2,
} as const;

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
export const markdownList = { dotSize: 5, dotTop: 10, dotGap: 10, numberGap: 6 } as const;

// The frame's 0.5pt rules read lighter than the 1px hairline.
export const markdownTable = {
  radius: 14,
  padX: 12,
  padY: 8,
  fadeWidth: 44,
  rule: 0.5,
} as const;

export const sourceChip = {
  height: 30,
  padLeft: 8,
  padRight: 10,
  moreInset: 9,
  gap: 4,
  icon: 13,
} as const;

export const searchHit = {
  // Reading margin less the bleed past the text.
  insetX: 6,
  padY: 8,
  radius: 14,
  bleedX: 10,
  // Keeps the question that led to the hit in view above it.
  contextAbove: 142,
} as const;

// The quiet line under a reply that saved or forgot a fact.
export const memoryNote = { minHeight: 24, linkGap: space[6] } as const;

export const sourcesRow = { gap: 6 } as const;

// The site tile (.q-logo-md) is larger than a settings icon tile.
export const sourcesSheet = {
  logoSize: 36,
  logoRadius: 11,
  logoStroke: strokeWidth.row,
  listPadBottom: 34,
} as const;
