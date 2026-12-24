// A Lucide glyph at a size from iconSize and a stroke step, in a tone's ink: no hand-set strokeWidth at a call site.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, strokeWidth } from "@/lib/design/tokens/foundation";
import type { DesignColors } from "@/lib/design/tokens/colors";
import type { Tone } from "@/components/ui/vocabulary";

export type IconSizeStep = keyof typeof iconSize;
export type IconStroke = keyof typeof strokeWidth;

export interface IconProps {
  icon: LucideIcon;
  // A step of iconSize; a number only for an off-ramp glyph a frame draws (a component token) or a measured size.
  size?: IconSizeStep | number;
  stroke?: IconStroke;
  tone?: Tone;
  // A hue that is not a tone (a promise's tint, the ink on an accent disc); wins over `tone`.
  color?: string;
  accessibilityLabel?: string;
  testID?: string;
}

export function toneColor(tone: Tone, colors: DesignColors): string {
  if (tone === "muted") return colors.labelSecondary;
  if (tone === "accent") return colors.primary;
  if (tone === "destructive") return colors.destructive;
  return colors.foreground;
}

export function Icon({
  icon: Glyph,
  size = "md",
  stroke = "bold",
  tone = "default",
  color,
  accessibilityLabel,
  testID,
}: IconProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Glyph
      size={typeof size === "number" ? size : iconSize[size]}
      color={color ?? toneColor(tone, colors)}
      strokeWidth={strokeWidth[stroke]}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}
