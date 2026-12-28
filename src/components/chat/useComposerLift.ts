// The room the composer opens under itself for the keyboard, frame by frame while it moves.

import { useEffect } from "react";
import { useKeyboardHandler } from "react-native-keyboard-controller";
import { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { timingsNamed } from "@/lib/design/tokens";
import { decelerateEasing } from "@/lib/design/motion";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";

interface LiftStyle {
  paddingBottom: number;
}

// `padGivenBack` is the part of the resting bottom pad the keyboard replaces.
export function useComposerLift(isOwner: boolean, padGivenBack: number): ReturnType<typeof useAnimatedStyle<LiftStyle>> {
  const height = useSharedValue<number>(0);
  const openHeight = useSharedValue<number>(0);
  useKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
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
        height.value = e.height;
      },
    },
    [],
  );
  // The frames above can go missing after a sheet or a hardware keyboard: where the keyboard settled has the last word.
  const settledHeight = useSettledKeyboard((k) => k.height);
  useEffect(() => {
    if (settledHeight > 0) openHeight.value = settledHeight;
    if (height.value === settledHeight) return;
    height.value = withTiming(settledHeight, { duration: timingsNamed.sheetSlide, easing: decelerateEasing });
  }, [settledHeight, height, openHeight]);
  return useAnimatedStyle(
    () => ({
      paddingBottom:
        isOwner && openHeight.value > 0 ? Math.max(openHeight.value - padGivenBack, 0) * (height.value / openHeight.value) : 0,
    }),
    [isOwner, padGivenBack],
  );
}
