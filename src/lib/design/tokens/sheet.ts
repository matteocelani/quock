import { radius, size } from "@/lib/design/tokens/foundation";

// iOS 27 floating card geometry. Dismiss when drag distance or release velocity passes its threshold.
export const sheetPrimitive = {
  offscreenTranslateY: 800,
  scrimBlurIntensity: 14,
  dismissDistanceThreshold: 120,
  dismissVelocityThreshold: 1000,
  upwardRubberBandFactor: 0.3,
  // Seconds of release velocity added to the drop point when picking the nearest detent.
  detentProjection: 0.1,
  insetMargin: 6,
  cornerRadiusTop: radius.sheet,
  cornerRadiusBottom: 58,
  grabberWidth: 40,
  grabberHeight: 5,
  grabberTopOffset: 8,
  grabberGap: 14,
  headMinHeight: 36,
  headInsetX: 16,
  headTop: 14,
} as const;

// Dynamic Type selects the AX3 tier so the sheet never carries its own bare measurements.
const regularModelSheetMetrics = {
  filterHeight: 32,
  filterPadX: 12,
  filterGap: 8,
  filterIcon: 15,
  inUsePad: 16,
  inUseGap: 12,
  capabilityHeight: 28,
  capabilityPadX: 11,
  capabilityIcon: 14,
  rowGap: 12,
  rowLogoTop: 0,
  rowPadTop: 8,
  rowPadBottom: 8,
  rowBodyGap: 2,
  nameGap: 6,
  factsGap: 7,
  factIcon: 15,
  factLabelGap: 6,
  capabilityGap: 4,
  capabilityRowGap: 6,
  filterInnerGap: 6,
  rowMinHeight: size.hitTargetMin,
  chipHeight: 28,
  chipPadX: 11,
  chipGlyph: 13,
  noteGlyph: 14,
  chipProgressWidth: 34,
  chipProgressHeight: 4,
  listGap: 14,
  sectionGap: 8,
} as const;

type ModelSheetMetrics = {
  -readonly [K in keyof typeof regularModelSheetMetrics]: number;
};

export const modelSheetMetrics: Record<
  "regular" | "accessibility",
  ModelSheetMetrics
> = {
  regular: regularModelSheetMetrics,
  accessibility: {
    ...regularModelSheetMetrics,
    filterHeight: 48,
    filterPadX: 18,
    filterGap: 10,
    filterIcon: 24,
    inUsePad: 18,
    inUseGap: 14,
    capabilityHeight: 44,
    capabilityPadX: 16,
    capabilityIcon: 22,
    rowGap: 14,
    rowLogoTop: 16,
    rowPadTop: 14,
    rowPadBottom: 16,
    rowBodyGap: 4,
    nameGap: 8,
    factsGap: 16,
    factIcon: 24,
    capabilityGap: 8,
    capabilityRowGap: 8,
    filterInnerGap: 8,
    chipHeight: 44,
    chipPadX: 16,
    chipGlyph: 20,
    noteGlyph: 22,
    chipProgressWidth: 52,
    chipProgressHeight: 6,
    listGap: 16,
    sectionGap: 10,
  },
} as const;
