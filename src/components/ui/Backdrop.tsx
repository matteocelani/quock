// The scrim behind an overlay: dims what is under it and dismisses on a press. It fades even under Reduce Motion,
// since a fade is what stands in for the motion there.

import React, { useEffect } from "react";
import { Pressable as RNPressable, StyleSheet } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { timingsNamed } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface BackdropProps {
  onPress: () => void;
  accessibilityLabel: string;
  // sheet = the light sheet and drawer scrim; alert = the deeper dialog one; clear paints only its children.
  variant?: "sheet" | "alert" | "clear";
  // Fades itself in and out; without it, or `progress`, the scrim is simply shown.
  isOpen?: boolean;
  // 0 → 1 from the caller, for a scrim that rides a drag or a spring.
  progress?: SharedValue<number>;
  duration?: number;
  // False lets touches through, as a closing drawer does.
  isInteractive?: boolean;
  zIndex?: number;
  // Layers over the tint and under the press target: a blur, a glass tint.
  children?: React.ReactNode;
}

export function Backdrop({
  onPress,
  accessibilityLabel,
  variant = "sheet",
  isOpen,
  progress,
  duration = timingsNamed.sheetSlide,
  isInteractive = true,
  zIndex,
  children,
}: BackdropProps): React.ReactElement {
  const colors = useThemeColors();
  const own = useSharedValue<number>(isOpen === undefined ? 1 : 0);
  useEffect(() => {
    if (isOpen === undefined) return;
    own.value = withTiming(isOpen ? 1 : 0, { duration, reduceMotion: ReduceMotion.Never });
  }, [isOpen, duration, own]);
  const source = progress ?? own;
  const fadeStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, source.value) }));
  const tint = variant === "sheet" ? colors.scrimSheet : variant === "alert" ? colors.scrim : undefined;
  return (
    <Animated.View
      pointerEvents={isInteractive ? "auto" : "none"}
      style={[StyleSheet.absoluteFill, { backgroundColor: tint, zIndex }, fadeStyle]}
    >
      {children}
      <RNPressable
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      />
    </Animated.View>
  );
}
