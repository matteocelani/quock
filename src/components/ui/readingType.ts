// What a Text wears on a surface with its own reading size (the Mac's thread): its variant's size, its leading and the
// gaps around it, all grown together.

import { StyleSheet, type StyleProp, type TextStyle } from "react-native";
import type { TextVariant } from "@/components/ui/Text";
import { macReadingType } from "@/lib/design/tokens/components/macThread";
import { grow } from "@/lib/device/readingScale";

const GROWING = ["fontSize", "lineHeight", "marginTop", "marginBottom"] as const;

function typeOf(variant: TextVariant | undefined): TextStyle {
  // A span with no variant inherits, already grown, from the text around it.
  if (variant === undefined) return {};
  return macReadingType[variant === "code" ? "footnote" : variant];
}

export function scaledTextStyle(variant: TextVariant | undefined, style: StyleProp<TextStyle>, scale: number): TextStyle {
  const grown: TextStyle = { ...typeOf(variant), ...StyleSheet.flatten(style) };
  for (const key of GROWING) {
    const value = grown[key];
    if (typeof value === "number") grown[key] = grow(value, scale);
  }
  return grown;
}
