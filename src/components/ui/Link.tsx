// A text link (.q-link): accent text, an optional trailing glyph, and a touch area lifted to the 44pt minimum around a
// line that stays quiet. "link" opens something outside the app; an in-app action keeps "button".

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import type { Insets, StyleProp, TextStyle, ViewStyle } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text, type TextCap, type TextVariant, type TextWeight } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";

const L = componentLayout.link;

export interface LinkProps {
  children: string;
  onPress: () => void;
  variant?: TextVariant;
  weight?: TextWeight;
  // Muted for a quiet link among others (the legal links); accent otherwise.
  tone?: "accent" | "muted";
  // A glyph after the text (↗ for a page outside the app), sized with the text unless a frame sizes it.
  icon?: LucideIcon;
  iconSize?: number;
  // Inside a sentence: the link is part of the surrounding Text, inheriting its type unless told otherwise.
  isInline?: boolean;
  // For text its caller sizes from the text scale itself (Consent's AX layout).
  cap?: TextCap;
  textStyle?: StyleProp<TextStyle>;
  // The touchable's own box: padding set here stays inside the touch area, unlike a wrapper's.
  style?: ViewStyle;
  hitSlop?: Insets;
  accessibilityRole?: "link" | "button";
  accessibilityLabel?: string;
  testID?: string;
}

export function Link({
  children,
  onPress,
  variant,
  weight,
  tone = "accent",
  icon,
  iconSize,
  isInline = false,
  cap,
  textStyle,
  style,
  hitSlop = L.hitSlop,
  accessibilityRole = "button",
  accessibilityLabel,
  testID,
}: LinkProps): React.ReactElement {
  const { isLarge } = useTextScale();
  if (isInline) {
    return (
      <Text
        variant={variant}
        weight={weight}
        tone={tone}
        cap={cap}
        style={textStyle}
        onPress={onPress}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        {children}
      </Text>
    );
  }
  const textVariant = variant ?? "footnote";
  const glyph = textVariant === "subhead" ? L.subhead : L.footnote;
  return (
    <Pressable
      onPress={onPress}
      hasHaptic={false}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? children}
      hitSlop={hitSlop}
      style={style}
      testID={testID}
    >
      <HStack style={{ gap: glyph.glyphGap }}>
        <Text variant={textVariant} weight={weight ?? "semibold"} tone={tone} cap={cap} style={textStyle}>
          {children}
        </Text>
        {icon ? <Icon icon={icon} size={iconSize ?? (isLarge ? L.ax.glyph : glyph.glyph)} stroke="max" tone={tone} /> : null}
      </HStack>
    </Pressable>
  );
}
