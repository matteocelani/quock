// A control of the composer's bar: a glyph and a word with no fill, which the pointer washes. With `menu` it opens one.

import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import clsx from "clsx";
import React from "react";
import { MacPressable } from "@/components/mac/MacPressable";
import { useMacHover } from "@/components/mac/useMacHover";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { MacControl, type MacControlHandle } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const PILL = macComposer.control;

export interface MacComposerPillProps {
  ref?: React.Ref<MacControlHandle>;
  icon?: IconProps["icon"];
  label: string;
  accessibilityLabel: string;
  tooltip: string;
  // The accent says a switch is on, or a menu is off its automatic choice.
  isOn?: boolean;
  // The model's name is the button's point, so it keeps the full ink and a pair of chevrons.
  isModel?: boolean;
  hasWords?: boolean;
  isDisabled?: boolean;
  onPress?: () => void;
  menu?: readonly MacMenuItem[];
  onItemPress?: (id: string) => void;
  testID?: string;
}

export function MacComposerPill({
  ref,
  icon,
  label,
  accessibilityLabel,
  tooltip,
  isOn = false,
  isModel = false,
  hasWords = true,
  isDisabled = false,
  onPress,
  menu,
  onItemPress,
  testID,
}: MacComposerPillProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const ink = isDisabled ? colors.labelTertiary : isOn ? colors.primary : colors.labelSecondary;
  return (
    <MacControl
      {...(ref !== undefined ? { ref } : {})}
      {...(menu !== undefined ? { menu, accessibilityLabel } : {})}
      {...(onItemPress !== undefined ? { onItemPress } : {})}
      tooltip={tooltip}
      onHoverChange={onHoverChange}
      isDisabled={isDisabled}
      style={isModel ? SHRINK : {}}
    >
      <MacPressable
        // Without `isDisabled`: its ink already says so, and a press would dim it twice.
        {...(onPress !== undefined && !isDisabled ? { onPress } : {})}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={menu === undefined ? { selected: isOn, disabled: isDisabled } : { disabled: isDisabled }}
        {...(testID !== undefined ? { testID } : {})}
      >
        <HStack
          className={clsx(isHovered && !isDisabled && "bg-mac-hover")}
          style={{
            height: PILL.height,
            paddingHorizontal: PILL.padX,
            borderRadius: PILL.radius,
            gap: PILL.gap,
            ...(isModel ? { maxWidth: macComposer.modelMax } : {}),
          }}
        >
          {icon !== undefined ? <Icon icon={icon} size={PILL.glyph} color={ink} /> : null}
          {hasWords ? (
            <Text
              variant="callout"
              weight="medium"
              numberOfLines={1}
              // The middle goes, so the size tag at the end of a name stays.
              ellipsizeMode="middle"
              className="shrink"
              style={{ color: isModel ? colors.foreground : ink }}
            >
              {label}
            </Text>
          ) : null}
          {menu !== undefined ? <Icon icon={isModel ? ChevronsUpDown : ChevronDown} size={isModel ? PILL.modelChevron : PILL.chevron} stroke="strong" color={ink} /> : null}
        </HStack>
      </MacPressable>
    </MacControl>
  );
}

const SHRINK = { flexShrink: 1 } as const;
