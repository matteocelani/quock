// The only reader of the font scale: tokens with accessibility sizes pick their `ax` override from isLarge.

import { useWindowDimensions } from "react-native";

// iOS body is 17pt: AX1 is 28pt, so anything from ~1.6x is an accessibility size.
export const LARGE_TEXT_FONT_SCALE = 1.6;

export interface TextScale {
  fontScale: number;
  isLarge: boolean;
}

export function isLargeTextScale(fontScale: number): boolean {
  return fontScale >= LARGE_TEXT_FONT_SCALE;
}

// Reads the window, not DeviceProvider, so a surface outside the provider (the DB-open splash) still scales.
export function useTextScale(): TextScale {
  const { fontScale } = useWindowDimensions();
  return { fontScale, isLarge: isLargeTextScale(fontScale) };
}
