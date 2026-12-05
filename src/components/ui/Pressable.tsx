// Press-scale wrapper; animation runs on the UI thread via Reanimated. Routine taps stay silent (70-system behaviour spec).

import React from "react";
import {
  Pressable as RNPressable,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type AccessibilityRole,
  type AccessibilityState,
  type AccessibilityValue,
  type Insets,
  type LayoutChangeEvent,
  type View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { pressSpring } from "@/lib/design/motion";
import { splitPressableClass, splitPressableStyle } from "@/components/ui/pressableClass";
import { motion, opacity } from "@/lib/design/tokens";

export interface PressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Press-state scale target. Defaults to motion.scalePressDefault (0.97). */
  scale?: number;
  /** Plays a Light impact on press, unless Settings › Haptics is off. Defaults to false: a routine tap plays none. */
  hasHaptic?: boolean;
  isDisabled?: boolean;
  /** An icon-only action dims to the icon tier when disabled; a control dims to the control tier. */
  isIconAction?: boolean;
  className?: string;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
  // What a press does, where the label alone does not say (a long-press menu).
  accessibilityHint?: string;
  /** Defaults to "button"; pass "switch" for toggles, etc. */
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  /** Forwarded as-is: a slider's value, or the custom actions VoiceOver offers in its rotor (with their handler). */
  accessibilityValue?: AccessibilityValue;
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  /** Extends the touchable area past the visual bounds — for small targets like a remove badge. */
  hitSlop?: number | Insets;
  /** Optional press-state observers — let parents layer their own animations (e.g. background tint). */
  onPressIn?: () => void;
  onPressOut?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}

export const Pressable = React.forwardRef<View, PressableProps>(
  function Pressable(
    {
      children,
      onPress,
      onLongPress,
      scale = motion.scalePressDefault,
      hasHaptic = false,
      isDisabled = false,
      isIconAction = false,
      className,
      style,
      testID,
      accessibilityLabel,
      accessibilityHint,
      accessibilityRole = "button",
      accessibilityState,
      accessibilityValue,
      accessibilityActions,
      onAccessibilityAction,
      hitSlop,
      onPressIn,
      onPressOut,
      onLayout,
    },
    ref,
  ) {
    const haptics = useHaptics();
    const pressed = useSharedValue(0);
    const animatedStyle = useAnimatedStyle(() => {
      const scaleValue = 1 - pressed.value * (1 - scale);
      return { transform: [{ scale: scaleValue }] };
    }, [scale]);
    const split = splitPressableClass(className);
    const styleSplit = splitPressableStyle(style);
    // Spring (not timing) gives the in-out asymmetry the iOS finger-lift feel relies on.
    const handlePressIn = (): void => {
      pressed.value = withSpring(1, pressSpring);
      onPressIn?.();
    };

    const handlePressOut = (): void => {
      pressed.value = withSpring(0, pressSpring);
      onPressOut?.();
    };

    const handlePress = (): void => {
      if (isDisabled) return;
      // Through useHaptics, so Settings › Haptics silences it like every other haptic.
      if (hasHaptic) haptics.light();
      onPress?.();
    };
    // A long-press opens a menu here, and a menu opening plays Medium.
    const handleLongPress = (): void => {
      if (isDisabled) return;
      haptics.medium();
      onLongPress?.();
    };
    // Wrapping an `Animated.createAnimatedComponent(RNPressable)` breaks hit-testing on RN 0.83, so the transform animates on an inner Animated.View while the outer Pressable stays plain.
    return (
      <RNPressable
        ref={ref}
        disabled={isDisabled}
        onPress={handlePress}
        onLongPress={onLongPress !== undefined ? handleLongPress : undefined}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        hitSlop={hitSlop}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
        accessibilityValue={accessibilityValue}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        className={split.outer}
        style={styleSplit.outer}
        onLayout={onLayout}
      >
        <Animated.View
          className={split.inner}
          style={[styleSplit.inner, animatedStyle, isDisabled ? { opacity: isIconAction ? opacity.disabledIcon : opacity.disabled } : null]}
        >
          {children}
        </Animated.View>
      </RNPressable>
    );
  },
);
