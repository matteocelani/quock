// One face of a control giving way to another (send to stop): the new one rises into place as it fades in, the old one
// goes at once. Under Reduce Motion only the fade is left.

import { useEffect } from "react";
import type { ViewStyle } from "react-native";
import {
  type AnimatedStyle,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { swapEasing } from "@/lib/design/motion";
import { motion, timings, timingsNamed } from "@/lib/design/tokens";

type SwapStyle = AnimatedStyle<ViewStyle>;

export interface SwapStyles {
  first: SwapStyle;
  second: SwapStyle;
}

export function useSwap(isSecond: boolean): SwapStyles {
  const isReduced = useReducedMotion();
  // How far each face is in: 1 shown, 0 gone. They start where they are, so nothing plays on mount.
  const first = useSharedValue(isSecond ? 0 : 1);
  const second = useSharedValue(isSecond ? 1 : 0);
  useEffect(() => {
    const leaving = isSecond ? first : second;
    const coming = isSecond ? second : first;
    leaving.value = withTiming(0, { duration: timings.fast });
    coming.value = withTiming(1, {
      duration: timingsNamed.swapIn,
      easing: swapEasing,
    });
  }, [first, isSecond, second]);
  const rise = isReduced ? 0 : motion.swapRise;
  const firstStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: first.value,
    transform: [{ translateY: (1 - first.value) * rise }],
  }));
  const secondStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: second.value,
    transform: [{ translateY: (1 - second.value) * rise }],
  }));
  return { first: firstStyle, second: secondStyle };
}
