// A vertical run of children with a gap from the closed space scale, instead of a View with a hand-set `gap`.

import clsx from "clsx";
import React from "react";
import { View, type ViewProps } from "react-native";
import { space, type SpaceStep } from "@/lib/design/tokens/foundation";

export type StackAlign = "start" | "center" | "end" | "stretch";

export interface StackProps extends ViewProps {
  gap?: SpaceStep;
  // Cross-axis alignment; children stretch by default, as a View's do.
  align?: StackAlign;
  className?: string;
  children?: React.ReactNode;
}

const ALIGN_CLASSES: Record<StackAlign, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
};

export function Stack({ gap = 0, align, className, style, children, ...rest }: StackProps): React.ReactElement {
  return (
    <View
      {...rest}
      className={clsx(align !== undefined && ALIGN_CLASSES[align], className)}
      style={[gap === 0 ? null : { gap: space[gap] }, style]}
    >
      {children}
    </View>
  );
}
