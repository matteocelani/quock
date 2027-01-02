// The only reader of the font scale: tokens with accessibility sizes pick their `ax` override from isLarge.

import { useSyncExternalStore } from "react";
import { PixelRatio } from "react-native";

// iOS body is 17pt: AX1 is 28pt, so anything from ~1.6x is an accessibility size.
export const LARGE_TEXT_FONT_SCALE = 1.6;

export interface TextScale {
  fontScale: number;
  isLarge: boolean;
}

export function isLargeTextScale(fontScale: number): boolean {
  return fontScale >= LARGE_TEXT_FONT_SCALE;
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return (): void => {
    listeners.delete(onChange);
  };
}

const readFontScale = (): number => PixelRatio.getFontScale();

// DeviceProvider, which reads the window, calls it when the system text size changes.
export function announceTextScale(): void {
  listeners.forEach((onChange) => onChange());
}

// Reads the system's scale, not DeviceProvider's model, so a surface outside the provider (the DB-open splash) still
// scales; every text listens here, so a turn or a resize must not reach it.
export function useTextScale(): TextScale {
  const fontScale = useSyncExternalStore(subscribe, readFontScale);
  return { fontScale, isLarge: isLargeTextScale(fontScale) };
}
