// The room the composer opens under itself for the keyboard, frame by frame while it moves.

import { useCallback } from "react";
import { useKeyboardHandler } from "react-native-keyboard-controller";
import { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { timingsNamed } from "@/lib/design/tokens";
import { decelerateEasing } from "@/lib/design/motion";
import { isSettleCurrent, useKeyboardSettled } from "@/lib/device/settledKeyboard";

interface LiftStyle {
  paddingBottom: number;
}

// `padGivenBack` is the part of the resting bottom pad the keyboard replaces.
export function useComposerLift(isOwner: boolean, padGivenBack: number): ReturnType<typeof useAnimatedStyle<LiftStyle>> {
  const height = useSharedValue<number>(0);
  const openHeight = useSharedValue<number>(0);
  const announcedHeight = useSharedValue<number | null>(null);
  useKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
        announcedHeight.value = e.height;
        if (e.height > 0) openHeight.value = e.height;
      },
      onMove: (e) => {
        "worklet";
        height.value = e.height;
      },
      onInteractive: (e) => {
        "worklet";
        height.value = e.height;
      },
      onEnd: (e) => {
        "worklet";
        announcedHeight.value = e.height;
        height.value = e.height;
      },
    },
    [],
  );
  // The frames above can go missing after a sheet or a hardware keyboard: where the keyboard settled has the last word.
  const correct = useCallback(
    (settledHeight: number): void => {
      if (!isSettleCurrent(settledHeight, announcedHeight.value)) return;
      if (settledHeight > 0) openHeight.value = settledHeight;
      if (height.value === settledHeight) return;
      height.value = withTiming(settledHeight, { duration: timingsNamed.sheetSlide, easing: decelerateEasing });
    },
    [announcedHeight, height, openHeight],
  );
  useKeyboardSettled(correct);
  return useAnimatedStyle(
    () => ({
      paddingBottom:
        isOwner && openHeight.value > 0 ? Math.max(openHeight.value - padGivenBack, 0) * (height.value / openHeight.value) : 0,
    }),
    [isOwner, padGivenBack],
  );
}
