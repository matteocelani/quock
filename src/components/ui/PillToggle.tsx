// The composer's Search / Thinking toggle: an accent-washed pill when on, an outlined one when off.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, iconSize, opacity, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface PillToggleProps {
  icon: LucideIcon;
  label: string;
  isOn: boolean;
  onPress: () => void;
  testID?: string;
}

export function PillToggle({ icon: Icon, label, isOn, onPress, testID }: PillToggleProps): React.ReactElement {
  const colors = useThemeColors();
  const layout = componentLayout.pillToggle;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={label}
      testID={testID}
      className="rounded-full"
      style={{
        backgroundColor: isOn ? withAlpha(colors.primary, opacity.pillToggleWash) : "transparent",
        borderWidth: isOn ? 0 : 1,
        borderColor: colors.separatorOpaque,
      }}
    >
      {/* The row lives inside: Pressable wraps its children, so a gap or padding on it would not reach them. */}
      <View
        className="flex-row items-center"
        style={{
          height: isOn ? layout.height : layout.height - 2,
          paddingLeft: isOn ? layout.padLeftOn : layout.padLeftOff,
          paddingRight: layout.padRight,
          gap: layout.gap,
        }}
      >
      {isOn ? (
        <View
          className="items-center justify-center rounded-full"
          style={{ width: layout.glyphDisc, height: layout.glyphDisc, backgroundColor: colors.primary }}
        >
          <Icon size={iconSize.sm} color={colors.primaryForeground} strokeWidth={strokeWidth.bold} />
        </View>
      ) : (
        <Icon size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
      )}
      <Text className={isOn ? "font-sans font-semibold text-subhead text-primary" : "font-sans font-semibold text-subhead text-label-secondary"}>
        {label}
      </Text>
      </View>
    </Pressable>
  );
}
