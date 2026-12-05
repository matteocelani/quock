// The capsule chip: md toggles a filter (.q-filter-chip, accent when on, a check in place of its glyph), sm states a fact
// (.q-cap). With an onPress it is a switch; without one it is plain information.

import { type LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const C = componentLayout.chip;

export interface ChipProps {
  label: string;
  // The glyph while off; a chip that is on shows a check instead.
  icon?: LucideIcon;
  // A mark that is not a Lucide glyph (the usage meter), in the glyph's place.
  leading?: React.ReactNode;
  count?: number;
  isOn?: boolean;
  onPress?: () => void;
  size?: "sm" | "md";
  testID?: string;
}

function ChipBody({ label, icon, leading, count, isOn = false, size = "md" }: ChipProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  const recipe = size === "sm" ? (isLarge ? C.sm.ax : C.sm) : isLarge ? C.md.ax : C.md;
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  const glyph = isOn ? (
    <Icon icon={Check} size={recipe.icon} stroke="strong" color={ink} />
  ) : (
    (leading ?? (icon ? <Icon icon={icon} size={recipe.icon} stroke="heavy" color={ink} /> : null))
  );
  return (
    <HStack
      className={isOn ? "rounded-full bg-primary" : "rounded-full bg-fill-tertiary"}
      style={{ minHeight: recipe.height, paddingHorizontal: recipe.padX, gap: recipe.gap }}
    >
      {glyph}
      {size === "sm" ? (
        <Text variant="footnote" weight="semibold" style={isLarge ? undefined : { letterSpacing: C.sm.tracking }}>
          {label}
        </Text>
      ) : (
        // A wrapped row gives each chip at most the row's width: past it the label wraps inside the capsule.
        <Text variant="subhead" weight="medium" className="shrink" style={{ color: ink }}>
          {label}
        </Text>
      )}
      {count !== undefined ? (
        <Text variant="subhead" tone="muted" style={isOn ? { color: ink, opacity: C.countOnOpacity } : undefined}>
          {count}
        </Text>
      ) : null}
    </HStack>
  );
}

export function Chip(props: ChipProps): React.ReactElement {
  const { label, count, isOn = false, onPress, testID } = props;
  if (onPress === undefined) {
    return (
      <View testID={testID}>
        <ChipBody {...props} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      testID={testID}
      className="max-w-full"
    >
      <ChipBody {...props} />
    </Pressable>
  );
}
