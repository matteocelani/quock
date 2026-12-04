// Kept for its callers while they move to useTextScale() from src/lib/device/textScale.

import { useTextScale } from "@/lib/device/textScale";

export {
  isLargeTextScale,
  LARGE_TEXT_FONT_SCALE,
} from "@/lib/device/textScale";

export function useIsLargeText(): boolean {
  return useTextScale().isLarge;
}
