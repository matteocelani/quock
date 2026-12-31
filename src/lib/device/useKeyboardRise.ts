// The keyboard's own movement, frame by frame on the UI thread. The settled state speaks half a second late,
// so whatever moves with the keyboard reads this instead.

import { useCallback, useLayoutEffect } from "react";
import {
  useGenericKeyboardHandler,
  useKeyboardContext,
} from "react-native-keyboard-controller";
import { useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";
import { keyboardOverlap, useKeyboardGap } from "@/lib/device/keyboardOverlap";
import { isSettleCurrent, useKeyboardSettled } from "@/lib/device/settledKeyboard";

export interface KeyboardRise {
  // 0 down, 1 up; past 1 for a moment while an open keyboard shrinks.
  progress: SharedValue<number>;
  // How much of the window it will cover, known from the start of the rise and kept while it goes down.
  openHeight: Readonly<SharedValue<number>>;
  isMoving: SharedValue<boolean>;
}

// Not the library's own progress: it divides by the announced height, which is 0 when a hardware keyboard takes over.
function shareOf(height: number, openHeight: number): number {
  "worklet";
  return openHeight > 0 ? height / openHeight : 0;
}

export function useKeyboardRise(): KeyboardRise {
  // The library's hooks for this also set Android's resize mode and reset it when they leave, while the composer still
  // needs it; its context and the generic handler below do not.
  const { reanimated: current } = useKeyboardContext();
  const progress = useSharedValue<number>(0);
  const openHeight = useSharedValue<number>(0);
  const isMoving = useSharedValue<boolean>(false);
  const announcedHeight = useSharedValue<number | null>(null);
  // Mounted with the keyboard already up, no event would say so.
  useLayoutEffect(() => {
    progress.value = current.progress.value;
    openHeight.value = Math.abs(current.height.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useGenericKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
        isMoving.value = true;
        announcedHeight.value = e.height;
        if (e.height <= 0) return;
        // Already up and changing height (suggestions, emoji): the same place on screen, told against the new height.
        if (openHeight.value > 0) progress.value *= openHeight.value / e.height;
        openHeight.value = e.height;
      },
      onMove: (e) => {
        "worklet";
        progress.value = shareOf(e.height, openHeight.value);
      },
      onInteractive: (e) => {
        "worklet";
        progress.value = shareOf(e.height, openHeight.value);
      },
      onEnd: (e) => {
        "worklet";
        announcedHeight.value = e.height;
        progress.value = shareOf(e.height, openHeight.value);
        isMoving.value = false;
      },
    },
    [],
  );
  // As in the composer's lift: frames can go missing, and where the keyboard settled has the last word.
  const correct = useCallback(
    (settledHeight: number): void => {
      if (!isSettleCurrent(settledHeight, announcedHeight.value)) return;
      if (settledHeight > 0) openHeight.value = settledHeight;
      progress.value = settledHeight > 0 ? 1 : 0;
      isMoving.value = false;
    },
    [announcedHeight, isMoving, openHeight, progress],
  );
  useKeyboardSettled(correct);
  const gap = useKeyboardGap();
  const openOverlap = useDerivedValue(() => keyboardOverlap(openHeight.value, gap.value));
  return { progress, openHeight: openOverlap, isMoving };
}
