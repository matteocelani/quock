// Preset geometry for RowFrame, kept in one pure map so Dynamic Type and separator compensation cannot diverge.

import { componentLayout, size as designSize } from "@/lib/design/tokens";

export type RowFramePreset =
  | "list"
  | "card"
  | "fact"
  | "notice"
  | "sheet"
  | "drawer"
  | "profile"
  | "model"
  | "chat";
export type RowFrameSize = "sm" | "md" | "lg";
export type RowFrameSeparator = "none" | "inset-to-text" | "full";

const L = componentLayout.listSection;
const R = componentLayout.row;
const D = componentLayout.drawer;

interface FrameMetrics {
  minHeight: number;
  padY: number | undefined;
  padLeft: number;
  padRight: number;
  gap: number;
  bodyGap: number;
  radius: number | undefined;
}

export function frameMetrics(
  preset: RowFramePreset,
  size: RowFrameSize,
  isLarge: boolean,
  separator: RowFrameSeparator,
): FrameMetrics {
  if (preset === "profile") {
    return {
      minHeight: D.profileRowHeight,
      padY: undefined,
      padLeft: D.profilePadLeft,
      padRight: D.profilePadRight,
      gap: D.profileGap,
      bodyGap: D.profileTextGap,
      radius: D.profileRadius,
    };
  }
  const card = R.card[size === "sm" ? "sm" : "md"];
  const regularGap =
    preset === "card" || preset === "fact" || preset === "sheet"
      ? R.lineGap
      : preset === "list" && size === "lg"
        ? R.list.lg.bodyGap
        : 0;
  const strokePad = separator === "full" ? L.stroke / 2 : 0;
  const regularPadY =
    preset === "card"
      ? card.padY
      : preset === "list" && size === "lg"
        ? R.list.lg.padY
        : L.rowPadY;
  return {
    minHeight: Math.max(
      designSize.hitTargetMin,
      preset === "card"
        ? card.minHeight
        : preset === "fact"
          ? R.fact.minHeight
          : preset === "list" && size === "sm"
            ? R.list.sm.minHeight
            : L.rowHeightRegular,
    ),
    padY: (isLarge ? L.ax.rowPadY : regularPadY) + strokePad,
    padLeft: preset === "card" ? R.sheetInsetX : L.insetX,
    padRight: L.rowPadRight,
    gap: isLarge ? L.ax.rowGap : L.rowGap,
    bodyGap: isLarge ? Math.max(regularGap, L.ax.bodyGap) : regularGap,
    radius: undefined,
  };
}
