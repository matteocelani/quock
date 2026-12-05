// A text link (.q-link): accent text, an optional trailing glyph, and a touch area lifted to the 44pt minimum around a
// line that stays quiet. "link" opens something outside the app; an in-app action keeps "button".

import { type LucideIcon } from "lucide-react-native";
import React from "react";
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
  // A bar's link (Cancel beside a search field) stops growing where its bar does.
  cap?: TextCap;
  // A glyph after the text (↗ for a page outside the app), sized with the text.
  icon?: LucideIcon;
  accessibilityRole?: "link" | "button";
  accessibilityLabel?: string;
  testID?: string;
}

export function Link({
  children,
  onPress,
  variant = "footnote",
  weight = "semibold",
  cap,
  icon,
  accessibilityRole = "button",
  accessibilityLabel,
  testID,
}: LinkProps): React.ReactElement {
  const { isLarge } = useTextScale();
  return (
    <Pressable
      onPress={onPress}
      hasHaptic={false}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? children}
      hitSlop={L.hitSlop}
      testID={testID}
    >
      <HStack style={{ gap: L.glyphGap }}>
        <Text variant={variant} weight={weight} tone="accent" cap={cap}>
          {children}
        </Text>
        {icon ? <Icon icon={icon} size={isLarge ? L.ax.glyph : L.glyph} stroke="max" tone="accent" /> : null}
      </HStack>
    </Pressable>
  );
}
