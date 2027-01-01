// A glyph that answers to the pointer: a wash on hover, its name in the tooltip, and a menu when it has one.

import React from "react";
import { View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { useMacHover } from "@/components/mac/useMacHover";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { MacControl, type MacControlHandle } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { macIconBox } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacIconButtonProps {
  ref?: React.Ref<MacControlHandle>;
  icon: IconProps["icon"];
  // What VoiceOver reads; `tooltip` adds the key where there is one.
  label: string;
  tooltip?: string;
  onPress?: () => void;
  menu?: readonly MacMenuItem[];
  onItemPress?: (id: string) => void;
  glyph?: number;
  stroke?: IconProps["stroke"];
  // A 28 circle, as the composer's controls are, in place of the 26 × 24 box.
  isRound?: boolean;
  isOn?: boolean;
  isDisabled?: boolean;
  color?: string;
  testID?: string;
}

export function MacIconButton({
  ref,
  icon,
  label,
  tooltip,
  onPress,
  menu,
  onItemPress,
  glyph = macIconBox.glyph,
  stroke = "bold",
  isRound = false,
  isOn = false,
  isDisabled = false,
  color,
  testID,
}: MacIconButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const box = isRound
    ? { width: macIconBox.round, height: macIconBox.round, borderRadius: macIconBox.round }
    : { width: macIconBox.width, height: macIconBox.height, borderRadius: macIconBox.radius };
  return (
    <MacControl
      {...(ref !== undefined ? { ref } : {})}
      {...(menu !== undefined ? { menu, accessibilityLabel: label } : {})}
      {...(onItemPress !== undefined ? { onItemPress } : {})}
      tooltip={tooltip ?? label}
      onHoverChange={onHoverChange}
      isDisabled={isDisabled}
    >
      <MacPressable
        {...(onPress !== undefined ? { onPress } : {})}
        isDisabled={isDisabled}
        isIconAction
        accessibilityLabel={label}
        accessibilityState={{ selected: isOn, disabled: isDisabled }}
        {...(testID !== undefined ? { testID } : {})}
      >
        <View
          className="items-center justify-center"
          style={{ ...box, backgroundColor: isHovered && !isDisabled ? colors.macHover : "transparent" }}
        >
          <Icon icon={icon} size={glyph} stroke={stroke} color={color ?? (isOn ? colors.primary : colors.labelSecondary)} />
        </View>
      </MacPressable>
    </MacControl>
  );
}
