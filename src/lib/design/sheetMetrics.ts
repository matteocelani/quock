// The model sheet's measurements (the regular tier, or its `ax` override at accessibility text sizes) and the frames'
// card insets around a hairline outline.

import { StyleSheet, type ViewStyle } from "react-native";
import { componentLayout, modelSheetMetrics } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";

const MP = componentLayout.modelPicker;

type Sheet = typeof modelSheetMetrics;
type SheetAx = Sheet["ax"];
// Each value is the regular step or its AX override, so a gap stays typed as a step of the space scale.
export type SheetMetrics = {
  readonly [K in Exclude<keyof Sheet, "ax">]: Sheet[K] | (K extends keyof SheetAx ? SheetAx[K] : never);
};

const AX_METRICS: SheetMetrics = { ...modelSheetMetrics, ...modelSheetMetrics.ax };

// Room a hairline takes in the design's layout beyond its own width: added to the padding beside each border.
export const HAIRLINE_ROOM = MP.hairlineBox - StyleSheet.hairlineWidth;

// A padded card's insets as the frames measure them: the content starts its top padding from the card's outer edge,
// and the bottom keeps a full point for the outline on top of its padding.
export function cardPadding(top: number, x: number, bottom: number): ViewStyle {
  return {
    paddingTop: top - StyleSheet.hairlineWidth,
    paddingBottom: bottom + HAIRLINE_ROOM + MP.hairlineBox,
    paddingHorizontal: x + HAIRLINE_ROOM,
  };
}

// The two tiers the sheet draws: the regular one, and the one accessibility text sizes (AX1 and up) stack and spell out.
export function useSheetMetrics(): SheetMetrics {
  return useTextScale().isLarge ? AX_METRICS : modelSheetMetrics;
}
