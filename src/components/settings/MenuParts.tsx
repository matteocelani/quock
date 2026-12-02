// The pieces of a Settings pull-down: its surface, a 44pt item with a trailing icon, and the hairline or gap between items.

import React, { type ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";

// The same recipe as the header's More menu: a raised card with a hairline ring, rounded like the glass menus.
export function MenuSurface({
  children,
  style,
}: {
  children: ReactNode;
  style: ViewStyle;
}): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="absolute overflow-hidden rounded-3xl bg-surface-raised-card"
      style={[{ borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }, style]}
    >
      {children}
    </View>
  );
}

export function MenuDivider(): React.ReactElement {
  return <View className="bg-separator" style={{ height: StyleSheet.hairlineWidth }} />;
}

// The 8pt band that sets a destructive item apart.
export function MenuGroupGap(): React.ReactElement {
  return <View className="bg-fill-tertiary" style={{ height: componentLayout.chatMenu.gap }} />;
}

export interface MenuItemProps {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isDanger?: boolean;
  // A leading check column, drawn for the current choice of a picker.
  hasCheckColumn?: boolean;
  isChecked?: boolean;
  CheckIcon?: LucideIcon;
}

export function MenuItem({
  label,
  icon: Icon,
  onPress,
  isDanger = false,
  hasCheckColumn = false,
  isChecked = false,
  CheckIcon,
}: MenuItemProps): React.ReactElement {
  const colors = useThemeColors();
  const tone = isDanger ? colors.destructive : colors.label;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={hasCheckColumn ? { selected: isChecked } : undefined}
      className="flex-row items-center justify-between px-4"
      style={{ minHeight: componentLayout.chatMenu.itemHeight }}
    >
      <View className="flex-row items-center" style={{ gap: 10 }}>
        {hasCheckColumn ? (
          <View style={{ width: iconSize.lg }}>
            {isChecked && CheckIcon ? (
              <CheckIcon size={iconSize.lg} color={tone} strokeWidth={2.4} />
            ) : null}
          </View>
        ) : null}
        <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-label"}>
          {label}
        </Text>
      </View>
      <Icon size={19} color={tone} strokeWidth={strokeWidth.bold} />
    </Pressable>
  );
}
