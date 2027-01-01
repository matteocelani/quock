import type { TextStyle } from "react-native";
import type { TextProps } from "@/components/ui/Text";
import { nativeText } from "@/lib/design/tokens";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";

// Headings walk the iOS type ramp (title-2 bold per Apple's Emphasized pairing, then semibold tiers); h6 leans on colour so deep headings read as headings without dwarfing the text.
// The frame sets every heading 4pt below the block gap and 12pt above what follows.
export const HEADING_TEXT: Record<1 | 2 | 3 | 4 | 5 | 6, Pick<TextProps, "variant" | "weight" | "tone">> = {
  1: { variant: "title2", weight: "bold" },
  2: { variant: "title3", weight: "semibold" },
  3: { variant: "headline" },
  4: { variant: "callout", weight: "semibold" },
  5: { variant: "subhead", weight: "semibold" },
  6: { variant: "subhead", weight: "semibold", tone: "muted" },
};

// The Mac's headings are off its type ramp, so they take the native text view's sizes.
export function headingType(level: 1 | 2 | 3 | 4 | 5 | 6): TextStyle | null {
  if (!IS_MAC_BUILD) return null;
  const { fontSize, lineHeight } = nativeText.styles[`heading${level}`];
  return { fontSize, lineHeight };
}
