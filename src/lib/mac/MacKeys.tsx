// A native area that hands over the keys a list or a field needs (arrows, Escape, Return, Delete) before UIKit acts on
// them. Renders a plain View where the module is not built.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

export type MacKey = "up" | "down" | "left" | "right" | "escape" | "return" | "delete" | "space" | "shiftSpace" | "pageUp" | "pageDown" | "home" | "end" | "tab" | "shiftTab";

interface NativeMacKeysRef {
  focus: () => Promise<void>;
}

interface NativeMacKeysProps {
  ref?: React.Ref<NativeMacKeysRef>;
  keys: readonly MacKey[];
  isFocusable: boolean;
  hasAutoFocus: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  onKey: (event: { nativeEvent: { key: MacKey } }) => void;
  onFocusChange: (event: { nativeEvent: { isFocused: boolean } }) => void;
  onType: (event: { nativeEvent: { text: string } }) => void;
}

const NativeView =
  requireOptionalNativeModule("MacShell") === null
    ? null
    : requireNativeView<NativeMacKeysProps>("MacShell", "MacKeys");

export interface MacKeysHandle {
  focus: () => void;
}

export interface MacKeysProps {
  ref?: React.Ref<MacKeysHandle>;
  // Only these are taken; every other key goes on to whoever has the focus.
  keys: readonly MacKey[];
  onKey: (key: MacKey) => void;
  // Takes the focus itself, as a list does; off, it only listens around a field inside it.
  isFocusable?: boolean;
  // Takes the focus once it is on screen.
  hasAutoFocus?: boolean;
  onFocusChange?: (isFocused: boolean) => void;
  // A letter pressed where nothing takes text.
  onType?: (text: string) => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function MacKeys({
  ref,
  keys,
  onKey,
  isFocusable = false,
  hasAutoFocus = false,
  onFocusChange,
  onType,
  style,
  children,
}: MacKeysProps): React.ReactElement {
  const view = React.useRef<NativeMacKeysRef>(null);
  React.useImperativeHandle(
    ref,
    () => ({
      focus: (): void => {
        view.current?.focus().catch((err: unknown) => {
          console.warn("[mac] the list did not take the focus:", err);
        });
      },
    }),
    [],
  );
  if (NativeView === null) return <View style={style}>{children}</View>;
  return (
    <NativeView
      ref={view}
      keys={keys}
      isFocusable={isFocusable}
      hasAutoFocus={hasAutoFocus}
      style={style}
      onKey={(event): void => onKey(event.nativeEvent.key)}
      onFocusChange={(event): void => onFocusChange?.(event.nativeEvent.isFocused)}
      onType={(event): void => onType?.(event.nativeEvent.text)}
    >
      {children}
    </NativeView>
  );
}
