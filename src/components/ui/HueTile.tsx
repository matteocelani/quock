// The design's hue tile (.q-hue): a glyph in a system hue over a wash of that hue, for Row iconTint and AI Data's status.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { Icon, type IconSizeStep } from "@/components/ui/Icon";
import { withAlpha } from "@/lib/design/color";
import { opacity } from "@/lib/design/tokens";

export interface HueTileProps {
  icon: LucideIcon;
  color: string;
  box: number;
  radius: number;
  glyph: IconSizeStep | number;
}

export function HueTile({ icon, color, box, radius, glyph }: HueTileProps): React.ReactElement {
  return (
    <View
      className="items-center justify-center"
      style={{ width: box, height: box, borderRadius: radius, backgroundColor: withAlpha(color, opacity.hueWash) }}
    >
      <Icon icon={icon} size={glyph} color={color} stroke="bold" />
    </View>
  );
}
