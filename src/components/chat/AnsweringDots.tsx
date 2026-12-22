// Three signature-ink dots that ripple on a chat row while its reply is still streaming in.

import React, { useEffect } from "react";
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { AnimatedHStack } from "@/components/ui/AnimatedStack";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";

const DOT_COUNT = 3;
const LAYOUT = componentLayout.drawer;

// The frame's fall-off, held still under Reduce Motion.
const REST_OPACITY: readonly number[] = [1, LAYOUT.answeringMid, LAYOUT.answeringDim];

interface DotProps {
  phase: SharedValue<number>;
  index: number;
  color: string;
  isStill: SharedValue<boolean>;
}

function Dot({ phase, index, color, isStill }: DotProps): React.ReactElement {
  const style = useAnimatedStyle(() => {
    "worklet";
    if (isStill.value) return { opacity: REST_OPACITY[index] ?? 1 };
    // Each dot trails the one before by a third of the cycle; opacity rises and falls as a triangle wave.
    const t = (phase.value + index / DOT_COUNT) % 1;
    const wave = t < 0.5 ? t * 2 : (1 - t) * 2;
    return { opacity: LAYOUT.answeringDim + wave * (1 - LAYOUT.answeringDim) };
  });
  return (
    <Animated.View
      className="rounded-full"
      style={[{ width: LAYOUT.answeringDot, height: LAYOUT.answeringDot, backgroundColor: color }, style]}
    />
  );
}

export function AnsweringDots(): React.ReactElement {
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const phase = useSharedValue(0);
  // Reduce Motion can change while the app runs, so the worklets read it from the UI thread.
  const isStill = useSharedValue(isReduced);
  useEffect(() => {
    isStill.value = isReduced;
  }, [isReduced, isStill]);
  useEffect(() => {
    if (isReduced) return;
    phase.value = withRepeat(withTiming(1, { duration: timingsNamed.answeringCycle, easing: Easing.linear }), -1, false);
    return (): void => cancelAnimation(phase);
  }, [isReduced, phase]);
  return (
    <AnimatedHStack align="center" style={{ gap: LAYOUT.answeringGap }} testID="chat-row-answering">
      {Array.from({ length: DOT_COUNT }, (_, index) => (
        <Dot key={index} phase={phase} index={index} color={colors.signatureInk} isStill={isStill} />
      ))}
    </AnimatedHStack>
  );
}
