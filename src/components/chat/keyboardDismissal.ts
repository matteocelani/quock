// The two drags that put the composer's keyboard away besides the thread's own follow-the-finger one.

import { useCallback, useEffect, useMemo } from "react";
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEvent,
} from "react-native";
import { Gesture, State, type NativeGesture, type PanGesture } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";
import { componentLayout } from "@/lib/design/tokens";
import { isIOS } from "@/lib/device/platform";
import { isKeyboardUpOrComing } from "@/lib/device/settledKeyboard";
import { COMPOSER_PULL_DOUBLE_TAP_MS, COMPOSER_PULL_MAX_HOLD_MS } from "@/modules/chat/constants";
import { isDownwardFlick } from "@/modules/chat/lib/keyboardFlick";

// The interactive dismissal needs the finger to reach the keyboard; a flick let go before that dismisses here. With
// none on screen a dismissal would only take the focus a hardware keyboard types into.
export function dismissKeyboardOnFlick(e: NativeSyntheticEvent<NativeScrollEvent>): void {
  if (isKeyboardUpOrComing() && isDownwardFlick(e.nativeEvent.velocity?.y, isIOS())) Keyboard.dismiss();
}

function hideKeyboard(): void {
  Keyboard.dismiss();
}

export interface ComposerPullDownOptions {
  isEnabled: boolean;
  // Top of the button row inside the card: a touch above it starts on the text.
  barTop: number;
  isEmpty: boolean;
  // The height past which the field scrolls its own text.
  maxFieldHeight: number;
}

export interface ComposerPullDown {
  card: PanGesture;
  field: NativeGesture | undefined;
  noteFieldHeight: (height: number) => void;
  noteSelection: (e: TextInputSelectionChangeEvent) => void;
}

// A pull down that starts on the composer card. On the text it gives way to a draft that scrolls and to a touch that
// selects or moves the caret: text already selected, a double tap, a long hold, a selection that changes on the way.
export function useComposerPullDown({ isEnabled, barTop, isEmpty, maxFieldHeight }: ComposerPullDownOptions): ComposerPullDown {
  const textBottom = useSharedValue<number>(barTop);
  const isFieldFull = useSharedValue<boolean>(false);
  const hasSelection = useSharedValue<boolean>(false);
  const isOnText = useSharedValue<boolean>(false);
  const touchedAt = useSharedValue<number>(0);
  const hasMovedCaret = useSharedValue<boolean>(false);
  useEffect(() => {
    textBottom.value = barTop;
  }, [barTop, textBottom]);
  // A send empties the field without telling its selection.
  useEffect(() => {
    if (isEmpty) hasSelection.value = false;
  }, [isEmpty, hasSelection]);

  const card = useMemo(() => {
    const { pullActivateY, pullFailX } = componentLayout.composerCard;
    return Gesture.Pan()
      .enabled(isEnabled)
      .activeOffsetY(pullActivateY)
      .failOffsetY(-pullActivateY)
      .failOffsetX([-pullFailX, pullFailX])
      .onTouchesDown((e, manager) => {
        const touch = e.changedTouches[0];
        const now = Date.now();
        const isSecondTap = isOnText.value && now - touchedAt.value < COMPOSER_PULL_DOUBLE_TAP_MS;
        isOnText.value = touch !== undefined && touch.y < textBottom.value;
        touchedAt.value = now;
        hasMovedCaret.value = false;
        if (isOnText.value && (isSecondTap || isFieldFull.value || hasSelection.value)) manager.fail();
      })
      .onTouchesMove((e, manager) => {
        const isHeld = Date.now() - touchedAt.value > COMPOSER_PULL_MAX_HOLD_MS;
        if (isOnText.value && (isHeld || hasMovedCaret.value) && e.state !== State.ACTIVE) manager.fail();
      })
      .onStart(() => {
        runOnJS(hideKeyboard)();
      });
  }, [isEnabled, textBottom, isFieldFull, hasSelection, isOnText, touchedAt, hasMovedCaret]);

  // Without this iOS's text view keeps the touch. On Android a pull that starts on the text does nothing: the field
  // cancels the pan as soon as it is touched, and only the rest of the card answers.
  const field = useMemo(() => (isIOS() ? Gesture.Native().simultaneousWithExternalGesture(card) : undefined), [card]);

  const noteFieldHeight = useCallback(
    (height: number): void => {
      isFieldFull.value = height >= maxFieldHeight;
    },
    [isFieldFull, maxFieldHeight],
  );
  const noteSelection = useCallback(
    (e: TextInputSelectionChangeEvent): void => {
      const { start, end } = e.nativeEvent.selection;
      hasSelection.value = start !== end;
      hasMovedCaret.value = true;
    },
    [hasSelection, hasMovedCaret],
  );
  return { card, field, noteFieldHeight, noteSelection };
}
