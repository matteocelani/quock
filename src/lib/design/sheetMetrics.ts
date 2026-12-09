// The model sheet's measurements (the regular tier, or its `ax` override at accessibility text sizes) and the room
// the frames give a hairline, shared by the model rows and their loading skeleton.

import { StyleSheet } from "react-native";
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

// The two tiers the sheet draws: the regular one, and the one accessibility text sizes (AX1 and up) stack and spell out.
export function useSheetMetrics(): SheetMetrics {
  return useTextScale().isLarge ? AX_METRICS : modelSheetMetrics;
}
