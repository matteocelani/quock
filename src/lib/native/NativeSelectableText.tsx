// Typed wrapper over the QuockSelectableText view (modules/native-text). Null where the module is not built — Android
// and Jest — so callers fall back to the React renderer instead of throwing.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";

interface NativeEvent<T> {
  nativeEvent: T;
}

export interface NativeSelectableTextProps {
  payload: string;
  previewSelection?: [number, number];
  style?: StyleProp<ViewStyle>;
  onMenuAction: (event: NativeEvent<{ id: string; text: string }>) => void;
  onLinkPress: (event: NativeEvent<{ href: string }>) => void;
  onLinkShare: (event: NativeEvent<{ href: string }>) => void;
  onContentSize: (event: NativeEvent<{ height: number }>) => void;
}

const MODULE_NAME = "QuockSelectableText";

function load(): React.ComponentType<NativeSelectableTextProps> | null {
  if (requireOptionalNativeModule(MODULE_NAME) === null) return null;
  try {
    return requireNativeView<NativeSelectableTextProps>(MODULE_NAME);
  } catch (err) {
    console.warn("[native-text] selectable text view unavailable:", err);
    return null;
  }
}

/** The native view, or null when this build does not include modules/native-text. */
export const NativeSelectableText = load();

export const isNativeSelectionSupported = NativeSelectableText !== null;
