// The keyboard's own movement, frame by frame on the UI thread. The settled state speaks half a second late,
// so whatever moves with the keyboard reads this instead.

import { useEffect, useLayoutEffect } from "react";
import {
  useGenericKeyboardHandler,
  useReanimatedKeyboardAnimation,
} from "react-native-keyboard-controller";
import { useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";

export interface KeyboardRise {
  // 0 down, 1 up.
  progress: SharedValue<number>;
  // The height it rises to, known from the start of the rise and kept while it goes down.
  openHeight: SharedValue<number>;
  isMoving: SharedValue<boolean>;
}

export function useKeyboardRise(): KeyboardRise {
  const current = useReanimatedKeyboardAnimation();
  const progress = useSharedValue<number>(0);
  const openHeight = useSharedValue<number>(0);
  const isMoving = useSharedValue<boolean>(false);
  // Mounted with the keyboard already up, no event would say so.
  useLayoutEffect(() => {
    progress.value = current.progress.value;
    openHeight.value = Math.abs(current.height.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Not useKeyboardHandler: leaving, it resets the Android resize mode the composer still needs.
  useGenericKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
        isMoving.value = true;
        if (e.height > 0) openHeight.value = e.height;
      },
      onMove: (e) => {
        "worklet";
        progress.value = e.progress;
      },
      onInteractive: (e) => {
        "worklet";
        progress.value = e.progress;
      },
      onEnd: (e) => {
        "worklet";
        progress.value = e.progress;
        isMoving.value = false;
      },
    },
    [],
  );
  // As in the composer's lift: frames can go missing, and where the keyboard settled has the last word.
  const settledHeight = useSettledKeyboard((k) => k.height);
  useEffect(() => {
    if (settledHeight > 0) openHeight.value = settledHeight;
    progress.value = settledHeight > 0 ? 1 : 0;
    isMoving.value = false;
  }, [settledHeight, isMoving, openHeight, progress]);
  return { progress, openHeight, isMoving };
}
