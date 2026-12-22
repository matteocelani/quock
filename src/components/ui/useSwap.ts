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
import { motion, timingsNamed } from "@/lib/design/tokens";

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
    // Gone at once: two faces fading across each other read as one doubled glyph.
    leaving.value = 0;
    coming.value = withTiming(1, {
      duration: timingsNamed.swapIn,
      easing: swapEasing,
    });
  }, [first, isSecond, second]);
  const rise = useSharedValue<number>(motion.swapRise);
  useEffect(() => {
    rise.value = isReduced ? 0 : motion.swapRise;
  }, [isReduced, rise]);
  const firstStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: first.value,
    transform: [{ translateY: (1 - first.value) * rise.value }],
  }));
  const secondStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: second.value,
    transform: [{ translateY: (1 - second.value) * rise.value }],
  }));
  return { first: firstStyle, second: secondStyle };
}
