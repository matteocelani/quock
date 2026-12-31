// A 44pt Liquid Glass orb holding one glyph, or with a label a quiet glass capsule in secondary ink. Glass is for
// controls over scrolling content only; a control on a card takes IconButton.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconSizeStep } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const ORB = componentLayout.floatingHeader.orbHeight;
const CAPSULE = componentLayout.composerCard.hint;

export interface OrbButtonProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
  label?: string;
  // The glyph's step: the header's own orb glyph unless a frame draws it larger (the settings back chevron).
  iconSize?: IconSizeStep;
  // accent: the one confirming control of a card, filled with the primary color. A glyph only, never a label.
  tone?: "default" | "accent";
  isDisabled?: boolean;
  testID?: string;
}

export function OrbButton({
  icon,
  onPress,
  accessibilityLabel,
  label,
  iconSize = "orb",
  tone = "default",
  isDisabled = false,
  testID,
}: OrbButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const isAccent = tone === "accent" && label === undefined;
  return (
    <GlassOrb
      variant="regular"
      isInteractive
      isDisabled={isDisabled}
      tintColor={isAccent ? colors.primary : undefined}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {label === undefined ? (
        <View className="items-center justify-center" style={{ width: ORB, height: ORB }}>
          <Icon
            icon={icon}
            size={iconSize}
            stroke={isAccent ? "max" : undefined}
            color={isAccent ? colors.primaryForeground : undefined}
          />
        </View>
      ) : (
        <HStack
          gap={CAPSULE.gap}
          style={{ minHeight: CAPSULE.height, paddingVertical: CAPSULE.padY, paddingLeft: CAPSULE.padLeft, paddingRight: CAPSULE.padRight }}
        >
          <Icon icon={icon} size={CAPSULE.glyph} stroke="heavy" tone="muted" />
          <Text variant="footnote" weight="medium" tone="muted">
            {label}
          </Text>
        </HStack>
      )}
    </GlassOrb>
  );
}
