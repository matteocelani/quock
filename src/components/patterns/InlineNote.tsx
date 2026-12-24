// One quiet line with no card: a glyph in its tint and secondary text (a removed model, a search that failed), with
// room for links on its trailing edge.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconSizeStep, type IconStroke } from "@/components/ui/Icon";
import { Text, type TextVariant } from "@/components/ui/Text";
import type { SpaceStep } from "@/lib/design/tokens/foundation";

export interface InlineNoteProps {
  icon?: LucideIcon;
  // A hue that says why (orange for storage, red for a failure); secondary label otherwise.
  tint?: string;
  iconSize?: IconSizeStep | number;
  // A note that may wrap: the line hangs from the top and the glyph sits this far down, level with the first line.
  glyphTop?: number;
  stroke?: IconStroke;
  text: string;
  variant?: Extract<TextVariant, "footnote" | "caption1">;
  gap?: SpaceStep;
  // Takes the row's free width, so trailing links sit on the edge; otherwise the line hugs its text.
  isFilling?: boolean;
  // Lines the text may take before it truncates; unlimited by default.
  numberOfLines?: number;
  trailing?: React.ReactNode;
  testID?: string;
}

export function InlineNote({
  icon,
  tint,
  iconSize = "md",
  glyphTop,
  stroke = "heavy",
  text,
  variant = "footnote",
  gap = 6,
  isFilling = false,
  numberOfLines,
  trailing,
  testID,
}: InlineNoteProps): React.ReactElement {
  const glyph = icon ? <Icon icon={icon} size={iconSize} stroke={stroke} tone="muted" color={tint} /> : null;
  return (
    <HStack gap={gap} align={glyphTop === undefined ? "center" : "stretch"} testID={testID}>
      {glyph !== null && glyphTop !== undefined ? <View style={{ paddingTop: glyphTop }}>{glyph}</View> : glyph}
      <Text variant={variant} tone="muted" className={isFilling ? "flex-1" : undefined} numberOfLines={numberOfLines}>
        {text}
      </Text>
      {trailing}
    </HStack>
  );
}
