// Reanimated counterparts of HStack and Stack for rows and columns whose own style moves on the UI thread.

import clsx from "clsx";
import React from "react";
import { type View } from "react-native";
import Animated from "react-native-reanimated";
import { ALIGN_CLASSES, JUSTIFY_CLASSES, type HStackProps } from "@/components/ui/HStack";
import { type StackProps } from "@/components/ui/Stack";
import { space } from "@/lib/design/tokens/foundation";

type AnimatedViewStyle = React.ComponentProps<typeof Animated.View>["style"];

export interface AnimatedHStackProps extends Omit<HStackProps, "style"> {
  style?: AnimatedViewStyle;
  ref?: React.Ref<View>;
}

export interface AnimatedStackProps extends Omit<StackProps, "style"> {
  style?: AnimatedViewStyle;
  ref?: React.Ref<View>;
}

export function AnimatedHStack({
  gap = 0,
  rowGap,
  align = "center",
  justify,
  isWrapping = false,
  className,
  style,
  children,
  ref,
  ...rest
}: AnimatedHStackProps): React.ReactElement {
  return (
    <Animated.View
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
    </Animated.View>
  );
}

export function AnimatedStack({
  gap = 0,
  align,
  className,
  style,
  children,
  ref,
  ...rest
}: AnimatedStackProps): React.ReactElement {
  return (
    <Animated.View
      {...rest}
      ref={ref}
      className={clsx(
        // Stack's align steps are a subset of HStack's, so HStack's table serves both.
        align !== undefined && ALIGN_CLASSES[align],
        className,
      )}
      style={[gap === 0 ? null : { gap: space[gap] }, style]}
    >
      {children}
    </Animated.View>
  );
}
