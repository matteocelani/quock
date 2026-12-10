import { iconSize, radius, size } from "@/lib/design/tokens/foundation";

export const modelPicker = {
  descriptionMaxLines: 2,
  cardRadius: radius.card,
  rowPadX: 14,
  notice: { gap: 8, padX: 4 },
  libraryLink: {
    sm: { glyph: 17 },
    md: { glyph: 19 },
  },
  // Tucked between the filter chips and the list.
  filterSummary: { gap: 4, pullUp: 4, pullDown: 2 },
  headGap: 2,
  defaultLinePull: 4,
  libraryGap: 14,
  freeSpaceInset: 6,
  // Aligns the usage meters down the list.
  contextMinWidth: 26,
  usageMeter: {
    regular: {
      width: 3,
      // drawn off the space scale
      gap: 1.5,
      radius: 1,
      heights: [5, 7, 9, 11],
    },
    large: { width: 4, gap: 2, radius: 1.5, heights: [7, 10, 13, 16] },
    accessibility: {
      width: 5,
      // drawn off the space scale
      gap: 3,
      radius: 1.5,
      heights: [9, 13, 17, 21],
    },
  },
  inUse: {
    logoGap: 14,
    textGap: 2,
    labelTracking: 0.3,
    titleTracking: -0.4,
    chipsTop: 2,
  },
  listPadBottom: 40,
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
    // Title to its line: drawn at 1, off the space scale.
    lineGap: 1,
    titleGap: 8,
    // Chips start under the title text: the 36pt logo plus its 12pt gap.
    chipIndent: 48,
    statusIndent: 50,
  },
  // The long-press menu lifts the chip one step taller and wider.
  liftedChip: { grow: 4, padGrow: 2 },
  chipProgressMargin: 2,
  // Accessibility text sizes step each tile up; lg already is the AX size.
  logo: {
    sm: { tile: 30, radius: 9, mark: 18, ax: { tile: 46, radius: 13, mark: 28 } },
    md: { tile: 36, radius: 11, mark: 20, ax: { tile: 48, radius: 14, mark: 26 } },
    lg: { tile: 48, radius: 14, mark: 26, ax: {} },
    xl: { tile: 52, radius: 15, mark: 28, ax: { mark: 30 } },
  },
  // The preparing spinner to its line: drawn at 5, off the space scale.
  spinnerGap: 5,
  swipeAction: { width: 84, gap: 8, labelGap: 4 },
} as const;

// Dynamic Type picks the `ax` override (AX1 and up), so the sheet never carries its own bare measurements.
export const modelSheetMetrics = {
  filterGap: 8,
  inUsePad: 16,
  inUseGap: 12,
  rowGap: 12,
  rowLogoTop: 0,
  rowPadTop: 8,
  rowPadBottom: 8,
  rowBodyGap: 2,
  nameGap: 6,
  // Between a row's facts (.q-model-meta): drawn at 7, off the space scale.
  factsGap: 7,
  factIcon: 15,
  factLabelGap: 6,
  capabilityRowGap: 6,
  rowMinHeight: size.hitTargetMin,
  chipHeight: 28,
  chipPadX: 11,
  chipGlyph: 13,
  noteGlyph: iconSize.sm,
  chipProgressWidth: 34,
  chipProgressHeight: 4,
  listGap: 14,
  sectionGap: 8,
  ax: {
    filterGap: 10,
    inUsePad: 18,
    inUseGap: 14,
    rowGap: 14,
    rowLogoTop: 16,
    rowPadTop: 14,
    rowPadBottom: 16,
    rowBodyGap: 4,
    nameGap: 8,
    factsGap: 16,
    factIcon: iconSize["2xl"],
    capabilityRowGap: 8,
    chipHeight: 44,
    chipPadX: 16,
    chipGlyph: iconSize.xl,
    noteGlyph: 22,
    chipProgressWidth: 52,
    chipProgressHeight: 6,
    listGap: 16,
    sectionGap: 10,
  },
} as const;
