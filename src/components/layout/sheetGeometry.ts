import type { Presentation } from "@/components/layout/presentation";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { Insets, Rect, Size } from "@/lib/device/types";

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

// The detent a card sits at, at the height it has once the window has changed size.
export function matchDetent(height: number, from: readonly number[], to: readonly number[]): number {
  const nearest = from.reduce(
    (picked, detent, index) => (Math.abs(detent - height) < Math.abs(from[picked] - height) ? index : picked),
    0,
  );
  return to[Math.min(nearest, to.length - 1)];
}

export interface CardFrame {
  left: number;
  top?: number;
  right?: number;
  bottom?: number;
  width?: number;
  height?: number;
  maxHeight?: number;
}

interface CardFrameInput {
  presentation: Presentation;
  window: Size;
  insets: Insets;
  // At the foot of its area: the room left at the card's sides and under it.
  side: number;
  foot: number;
  // A centred card's own height, once laid out.
  contentHeight: number;
}

// The card's place in the window, whatever region it belongs to. `maxHeight` is for an action sheet, whose choices scroll.
export function cardFrame({ presentation, window, insets, side, foot, contentHeight }: CardFrameInput): CardFrame {
  if (presentation.style === "modal") {
    const { x, y, width, height } = presentation.rect;
    return { left: x, top: y, width, height };
  }
  const { area } = presentation;
  if (presentation.style === "centred") {
    const { width } = presentation;
    return {
      left: area.x + (area.width - width) / 2,
      top: area.y + (area.height - contentHeight) / 2,
      width,
      maxHeight: area.height - Math.max(insets.top, insets.bottom) * 2,
    };
  }
  return {
    left: area.x + side,
    right: window.width - area.x - area.width + side,
    bottom: window.height - area.y - area.height + foot,
    maxHeight: area.height - insets.top - foot,
  };
}

// How far a centred card moves for the keyboard: only by what would be covered of it (`room` is what it has under it),
// and never past the `headroom` above it.
export function centredKeyboardLift(keyboardHeight: number, room: number, headroom: number): number {
  "worklet";
  return Math.max(-headroom, Math.min(0, room - keyboardHeight));
}
