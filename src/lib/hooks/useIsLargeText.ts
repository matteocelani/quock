// True when the user's text size is at an accessibility step (AX1 and up), where rows stack and titles wrap.

import { useWindowDimensions } from "react-native";

// iOS body is 17pt: AX1 is 28pt, so anything from ~1.6x is an accessibility size.
export const LARGE_TEXT_FONT_SCALE = 1.6;

export function isLargeTextScale(fontScale: number): boolean {
  return fontScale >= LARGE_TEXT_FONT_SCALE;
}

export function useIsLargeText(): boolean {
  return isLargeTextScale(useWindowDimensions().fontScale);
}
