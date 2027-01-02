// The keyboard is measured from the bottom of the display, so a window that ends above it (an iPad's) is covered by less.

import { useEffect } from "react";
import { useSharedValue, type SharedValue } from "react-native-reanimated";
import { useGapBelowWindow } from "@/lib/device/windowFold";

export function keyboardOverlap(keyboardHeight: number, gapBelowWindow: number): number {
  "worklet";
  return Math.max(0, keyboardHeight - gapBelowWindow);
}

// The gap for a worklet that follows the keyboard frame by frame.
export function useKeyboardGap(): SharedValue<number> {
  const gap = useGapBelowWindow();
  const value = useSharedValue<number>(gap);
  useEffect(() => {
    value.value = gap;
  }, [gap, value]);
  return value;
}
