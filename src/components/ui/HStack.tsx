// A horizontal run of children, centred on the cross axis unless told otherwise, with a gap from the space scale.
// Not `Row`: that name belongs to the list-row presets one level up (ARCHITECTURE.md › Components).

import clsx from "clsx";
import React from "react";
import { View, type ViewProps } from "react-native";
import { space, type SpaceStep } from "@/lib/design/tokens/foundation";

export type HStackAlign = "start" | "center" | "end" | "baseline" | "stretch";
export type HStackJustify = "start" | "center" | "end" | "between";

export interface HStackProps extends ViewProps {
  gap?: SpaceStep;
  // The gap between wrapped lines, where it differs from the gap between children.
  rowGap?: SpaceStep;
  align?: HStackAlign;
  justify?: HStackJustify;
  isWrapping?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const ALIGN_CLASSES: Record<HStackAlign, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  baseline: "items-baseline",
  stretch: "items-stretch",
};

export const JUSTIFY_CLASSES: Record<HStackJustify, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
};

export const HStack = React.forwardRef<View, HStackProps>(function HStack(
  { gap = 0, rowGap, align = "center", justify, isWrapping = false, className, style, children, ...rest },
  ref,
): React.ReactElement {
  return (
    <View
      {...rest}
      ref={ref}
      className={clsx(
        "flex-row",
        ALIGN_CLASSES[align],
        justify !== undefined && JUSTIFY_CLASSES[justify],
        isWrapping && "flex-wrap",
        className,
      )}
      style={[
        gap === 0 ? null : { gap: space[gap] },
        rowGap === undefined ? null : { rowGap: space[rowGap] },
        style,
      ]}
    >
      {children}
    </View>
  );
});
