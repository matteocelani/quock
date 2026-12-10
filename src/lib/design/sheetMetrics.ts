// The model sheet's measurements (the regular tier, or its `ax` override at accessibility text sizes) and the room
// the frames give a hairline, shared by the model rows and their loading skeleton.

import { StyleSheet } from "react-native";
import { componentLayout, modelSheetMetrics } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";

const MP = componentLayout.modelPicker;

const AX_METRICS = { ...modelSheetMetrics, ...modelSheetMetrics.ax };
// Each value is the regular step or its AX override, so a gap stays typed as a step of the space scale; a union, not a
// mapped type, so a read of `m.rowGap` still finds its token.
export type SheetMetrics = typeof modelSheetMetrics | typeof AX_METRICS;

// Room a hairline takes in the design's layout beyond its own width: added to the padding beside each border.
export const HAIRLINE_ROOM = MP.hairlineBox - StyleSheet.hairlineWidth;

// The two tiers the sheet draws: the regular one, and the one accessibility text sizes (AX1 and up) stack and spell out.
export function useSheetMetrics(): SheetMetrics {
  return useTextScale().isLarge ? AX_METRICS : modelSheetMetrics;
}
