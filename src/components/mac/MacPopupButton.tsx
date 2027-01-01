// A pop-up button: the chosen value and the two chevrons, with the choices in a native menu.

import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import React from "react";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { MacControl } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { macPopup } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacPopupButtonProps {
  value: string;
  menu: readonly MacMenuItem[];
  onItemPress: (id: string) => void;
  // Names the setting for VoiceOver, which then reads the value after it.
  accessibilityLabel: string;
  isDisabled?: boolean;
  testID?: string;
}

export function MacPopupButton({
  value,
  menu,
  onItemPress,
  accessibilityLabel,
  isDisabled = false,
  testID,
}: MacPopupButtonProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <MacControl
      menu={menu}
      onItemPress={onItemPress}
      isDisabled={isDisabled}
      accessibilityLabel={`${accessibilityLabel}, ${value}`}
      {...(testID !== undefined ? { testID } : {})}
    >
      <HStack
        className="rounded-full bg-fill-secondary"
        style={{
          height: macPopup.height,
          paddingLeft: macPopup.padLeft,
          paddingRight: macPopup.padRight,
          gap: macPopup.gap,
        }}
      >
        <Text numberOfLines={1} tone={isDisabled ? "tertiary" : "default"}>
          {value}
        </Text>
        <Icon icon={ChevronsUpDown} size={macPopup.chevron} stroke="max" color={colors.labelSecondary} />
      </HStack>
    </MacControl>
  );
}
