// Settings → Theme menu: System / Light / Dark in the same glass card as the chat actions menu, a check on the current one.

import React from "react";
import { Pressable as RNPressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Moon from "lucide-react-native/icons/moon";
import Sun from "lucide-react-native/icons/sun";
import SunMoon from "lucide-react-native/icons/sun-moon";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors, type ThemeMode } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import type { AnchorRect } from "@/lib/types/geometry";

export interface ThemeMenuProps {
  visible: boolean;
  // The Theme row's window rect, so the menu opens over its trailing edge.
  anchor: AnchorRect;
  mode: ThemeMode;
  onSelect: (mode: ThemeMode) => void;
  onClose: () => void;
}

const OPTIONS: readonly { mode: ThemeMode; label: string; icon: LucideIcon }[] = [
  { mode: "system", label: "System", icon: SunMoon },
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
];

export function ThemeMenu({ visible, anchor, mode, onSelect, onClose }: ThemeMenuProps): React.ReactElement | null {
  const colors = useThemeColors();
  const { width: windowWidth } = useWindowDimensions();
  if (!visible) return null;
  return (
    <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} pointerEvents="box-none">
      <RNPressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close menu" />
      <View
        className="absolute overflow-hidden rounded-3xl bg-surface-raised-card"
        style={{
          top: anchor.top,
          right: windowWidth - (anchor.left + anchor.width) + componentLayout.themeMenu.edgeInset,
          width: componentLayout.themeMenu.width,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        }}
      >
        {OPTIONS.map((option, index) => {
          const Icon = option.icon;
          const isCurrent = option.mode === mode;
          return (
            <React.Fragment key={option.mode}>
              {index > 0 ? <View className="bg-separator" style={{ height: StyleSheet.hairlineWidth }} /> : null}
              <Pressable
                onPress={(): void => onSelect(option.mode)}
                accessibilityLabel={option.label}
                accessibilityState={{ selected: isCurrent }}
                className="flex-row items-center px-4"
                style={{ minHeight: componentLayout.chatMenu.itemHeight }}
              >
                <View style={{ width: iconSize.xl }}>
                  {isCurrent ? <Check size={iconSize.md} color={colors.label} strokeWidth={strokeWidth.bold} /> : null}
                </View>
                <Text className="flex-1 pl-2 font-sans text-body text-label">{option.label}</Text>
                <Icon size={iconSize.md} color={colors.label} strokeWidth={strokeWidth.bold} />
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}
