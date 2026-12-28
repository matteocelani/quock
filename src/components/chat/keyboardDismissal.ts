// The two drags that put the composer's keyboard away besides the thread's own follow-the-finger one.

import { useMemo } from "react";
import { Keyboard, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Gesture, type PanGesture } from "react-native-gesture-handler";
import { componentLayout } from "@/lib/design/tokens";
import { isIOS } from "@/lib/device/platform";
import { isDownwardFlick } from "@/modules/chat/lib/keyboardFlick";

// The interactive dismissal needs the finger to reach the keyboard; a flick let go before that dismisses here.
export function dismissKeyboardOnFlick(e: NativeSyntheticEvent<NativeScrollEvent>): void {
  if (isDownwardFlick(e.nativeEvent.velocity?.y, isIOS())) Keyboard.dismiss();
}

// A pull down that starts on the composer card. It waits past a scroll view's own start distance, so a draft long
// enough to scroll takes the drag first.
export function useComposerPullDown(isEnabled: boolean): PanGesture {
  return useMemo(() => {
    const { pullActivateY, pullFailX } = componentLayout.composerCard;
    return Gesture.Pan()
      .enabled(isEnabled)
      .activeOffsetY(pullActivateY)
      .failOffsetY(-pullActivateY)
      .failOffsetX([-pullFailX, pullFailX])
      .runOnJS(true)
      .onStart(() => Keyboard.dismiss());
  }, [isEnabled]);
}
