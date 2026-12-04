import { radius } from "@/lib/design/tokens/foundation";

export const modelPicker = {
  descriptionMaxLines: 2,
  cardRadius: radius.card,
  rowPadX: 14,
  state: {
    padX: 20,
    gap: 6,
    tileGap: 10,
    icon: 26,
    actionsTop: 18,
    actionsGap: 10,
  },
  noMatches: { padTop: 22, padBottom: 6, buttonTop: 10 },
  notice: { gap: 8, padX: 4 },
  skeleton: {
    labelPadY: 2,
    barGap: 7,
    name: { height: 12, radius: 6 },
    line: { height: 9, radius: 5 },
    context: { height: 10, radius: 5 },
  },
  libraryLink: {
    sm: { minHeight: 52, padY: 8, glyph: 17 },
    md: { minHeight: 60, padY: 12, glyph: 19 },
  },
  // Tucked between the filter chips and the list.
  filterSummary: { gap: 4, pullUp: 4, pullDown: 2 },
  headGap: 2,
  // The AX frame stops the sheet's title at 28pt.
  titleMaxScale: 28 / 17,
  defaultLinePull: 4,
  edgeFade: { top: 24, bottom: 56 },
  libraryGap: 14,
  libraryStatePadY: 32,
  howItWorks: { minHeight: 56 },
  freeSpaceInset: 6,
  // Aligns the usage meters down the list.
  contextMinWidth: 26,
  filterCountOnOpacity: 0.75,
  inUse: {
    logoGap: 14,
    textGap: 2,
    labelTracking: 0.3,
    titleTracking: -0.4,
    chipsTop: 2,
  },
  listPadBottom: 40,
  // Keeps every fact of the In use chips on one line.
  capabilityTracking: -0.3,
  // The design lays each 0.5pt card border and row hairline out as a full point.
  hairlineBox: 1,
  chipGap: 6,
  sizeChipGap: 4,
  stoppedNote: { gap: 10, iconGap: 6, iconTop: 1 },
  familyCard: {
    padTop: 12,
    padX: 14,
    padBottom: 14,
    gap: 10,
    headGap: 12,
    lineGap: 1,
    titleGap: 8,
    // Chips start under the title text: the 36pt logo plus its 12pt gap.
    chipIndent: 48,
    statusIndent: 50,
  },
  // The long-press menu lifts the chip one step taller and wider.
  liftedChip: { grow: 4, padGrow: 2 },
  chipProgressMargin: 2,
  linkGlyphGap: 3,
  logo: {
    sm: { tile: 30, radius: 9, mark: 18 },
    md: { tile: 36, radius: 11, mark: 20 },
    lg: { tile: 48, radius: 14, mark: 26 },
    xl: { tile: 52, radius: 15, mark: 28 },
  },
  logoLarge: {
    sm: { tile: 46, radius: 13, mark: 28 },
    md: { tile: 48, radius: 14, mark: 26 },
    lg: { tile: 48, radius: 14, mark: 26 },
    xl: { tile: 52, radius: 15, mark: 30 },
  },
  spinnerGap: 5,
  swipeAction: { width: 84, gap: 8, labelGap: 4 },
} as const;
