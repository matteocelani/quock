// Press and accessibility surface used by RowFrame; preset geometry stays in the frame itself.

import React, { type ReactNode } from "react";
import {
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type AccessibilityValue,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { timingsNamed } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

interface HighlightPressableProps {
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityValue?: AccessibilityValue;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  separator?: ReactNode;
  children: ReactNode;
  ref?: React.Ref<View>;
}

// Grouped rows fade their fill without scaling; drawer and model presets keep the ordinary Pressable scale instead.
function HighlightPressable({
  children,
  separator,
  ...press
}: HighlightPressableProps): React.ReactElement {
  const colors = useThemeColors();
  const pressed = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: pressed.value }));
  return (
    <Pressable
      {...press}
      scale={1}
      onPressIn={(): void => {
        pressed.value = withTiming(1, {
          duration: timingsNamed.press,
          easing: springEasing,
        });
      }}
      onPressOut={(): void => {
        pressed.value = withTiming(0, {
          duration: baseAnimationDurationMs,
          easing: springEasing,
        });
      }}
    >
      <View>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.fillTertiary },
            animatedStyle,
          ]}
        />
        {children}
        {separator}
      </View>
    </Pressable>
  );
}

export interface RowSurfaceProps {
  children: React.ReactElement;
  separator?: ReactNode;
  hasHighlight: boolean;
  isPressable: boolean;
  isAccessible: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  accessibilityValue?: AccessibilityValue;
  ref?: React.Ref<View>;
}

export function RowSurface({
  children,
  separator,
  hasHighlight,
  isPressable,
  isAccessible,
  onPress,
  onLongPress,
  testID,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  accessibilityValue,
  ref,
}: RowSurfaceProps): React.ReactElement {
  if (isPressable && hasHighlight) {
    return (
      <HighlightPressable
        ref={ref}
        onPress={onPress}
        onLongPress={onLongPress}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={accessibilityValue}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
        separator={separator}
      >
        {children}
      </HighlightPressable>
    );
  }
  if (isPressable) {
    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        onLongPress={onLongPress}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={accessibilityValue}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
      >
        {children}
        {separator}
      </Pressable>
    );
  }
  return (
    <View
      ref={ref}
      testID={testID}
      accessible={isAccessible ? true : undefined}
      accessibilityLabel={isAccessible ? accessibilityLabel : undefined}
      accessibilityValue={isAccessible ? accessibilityValue : undefined}
      accessibilityState={isAccessible ? accessibilityState : undefined}
    >
      {children}
      {separator}
    </View>
  );
}
