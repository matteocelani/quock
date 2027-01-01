// A button of the composer for the keyboard: Tab reaches it, Space presses it, Escape goes back to the text. The accent
// ring stands outside it while it has the keyboard.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { moveTab, type TabStop } from "@/components/mac/tabOrder";
import { useTabStop } from "@/components/mac/useTabStop";
import { macField } from "@/lib/design/tokens/components/mac";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

const KEYS: readonly MacKey[] = ["tab", "shiftTab", "space", "escape"];

export interface MacTabStopProps {
  stop: TabStop;
  onPress: () => void;
  // Of the button itself; the ring goes around it.
  radius: number;
  isDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function MacTabStop({ stop, onPress, radius, isDisabled = false, style, children }: MacTabStopProps): React.ReactElement {
  const keysRef = useRef<MacKeysHandle>(null);
  const focus = useCallback((): void => keysRef.current?.focus(), []);
  const focusComposer = useMacWindowStore((s) => s.focusComposer);
  const [isFocused, setFocused] = useState<boolean>(false);
  useTabStop(stop, focus, !isDisabled);
  // Send dims as the message goes, and a dimmed button cannot hold the keyboard.
  useEffect(() => {
    if (isDisabled && isFocused) focusComposer();
  }, [focusComposer, isDisabled, isFocused]);
  // Gone with the keyboard, as Search is for a model that cannot use it, it would leave the keyboard to nobody.
  const hasKeyboardRef = useRef<boolean>(false);
  useLayoutEffect(
    () => () => {
      if (hasKeyboardRef.current) focusComposer();
    },
    [focusComposer],
  );
  const noteFocus = useCallback((isNowFocused: boolean): void => {
    hasKeyboardRef.current = isNowFocused;
    setFocused(isNowFocused);
  }, []);
  const handleKey = (key: MacKey): void => {
    if (key === "space") onPress();
    else if (key === "escape") focusComposer();
    else moveTab(stop, key === "shiftTab");
  };
  return (
    <MacKeys ref={keysRef} keys={KEYS} onKey={handleKey} isFocusable={!isDisabled} onFocusChange={noteFocus} style={style}>
      {isFocused ? (
        <View
          pointerEvents="none"
          className="absolute border-primary"
          style={{ inset: -macField.ring, borderWidth: macField.ring, borderRadius: radius + macField.ring, opacity: macField.ringOpacity }}
          testID={`tab-ring-${stop}`}
        />
      ) : null}
      {children}
    </MacKeys>
  );
}
