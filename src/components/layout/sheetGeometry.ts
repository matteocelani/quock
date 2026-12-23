import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { Rect } from "@/lib/device/types";

export interface SheetGeometry {
  // Card heights, one per detent, in the order the caller gave them.
  detents: number[];
  // How far below its rest the card starts and ends its slide.
  offscreen: number;
}

const FALLBACK_DETENT = 60;
// Detents are percents of the sheet region.
const PERCENT = 100;

function resolvePercent(snap: string | number): number {
  if (typeof snap === "number") return snap;
  // A plain pixel string falls back to 60% so the percent-based layout still composes with safe-areas.
  return snap.endsWith("%") ? parseFloat(snap) : FALLBACK_DETENT;
}

// Detents are shares of the sheet region; sliding by the region's height keeps even the tallest card off screen at the
// first frame of the open and the last of the close, on any display (a fixed distance left a strip on Pro Max).
export function sheetGeometry(region: Rect, snapPoints: readonly (string | number)[]): SheetGeometry {
  const percents = snapPoints.length > 0 ? snapPoints.map(resolvePercent) : [FALLBACK_DETENT];
  return {
    detents: percents.map((percent) => (percent / PERCENT) * region.height),
    offscreen: region.height,
  };
}

// The model picker's one detent: its card tops out a fixed gap below the region's top, whatever the display.
export function pickerSnapPoint(region: Rect): number {
  return ((region.height - componentLayout.modelPicker.sheetTopGap - sheetPrimitive.insetMargin) / region.height) * PERCENT;
}
