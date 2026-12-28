// The scrim behind an overlay: dims what is under it and dismisses on a press.

import React from "react";
import { Pressable as RNPressable, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface BackdropProps {
  onPress: () => void;
  accessibilityLabel: string;
  // sheet = the light sheet and drawer scrim; alert = the deeper dialog one; clear paints only its children.
  variant?: "sheet" | "alert" | "clear";
  // 0 → 1 from the caller, for a scrim that rides a slide, a drag or a spring; without it the scrim is simply shown.
  progress?: SharedValue<number>;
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
  progress,
  isInteractive = true,
  zIndex,
  children,
}: BackdropProps): React.ReactElement {
  const colors = useThemeColors();
  const own = useSharedValue<number>(1);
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
