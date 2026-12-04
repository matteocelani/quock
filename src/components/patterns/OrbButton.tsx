// The floating glass icon button: a 44pt Liquid Glass orb holding one glyph (back, open chats, scroll to latest).
// Glass belongs to controls over scrolling content only; a control on a card takes IconButton.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Icon, type IconSizeStep } from "@/components/ui/Icon";
import { componentLayout } from "@/lib/design/tokens";

const ORB = componentLayout.floatingHeader.orbHeight;

export interface OrbButtonProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
  // The glyph's step: the header's own orb glyph unless a frame draws it larger (the settings back chevron).
  iconSize?: IconSizeStep;
  isDisabled?: boolean;
  testID?: string;
}

export function OrbButton({
  icon,
  onPress,
  accessibilityLabel,
  iconSize = "orb",
  isDisabled = false,
  testID,
}: OrbButtonProps): React.ReactElement {
  return (
    <GlassOrb
      variant="regular"
      isInteractive
      isDisabled={isDisabled}
      onPress={onPress}
      borderRadius={999}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View className="items-center justify-center" style={{ width: ORB, height: ORB }}>
        <Icon icon={icon} size={iconSize} />
      </View>
    </GlassOrb>
  );
}
