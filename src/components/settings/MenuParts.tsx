// The pieces of a Settings pull-down: its surface, a 44pt item with a trailing icon, and the hairline or gap between items.

import { BlurView } from "expo-blur";
import React, { type ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";

// The trailing glyph's stroke in the design's menus (the kit's row icons are drawn at 1.9).
const MENU_ICON_STROKE = 1.9;

// The design's .q-menu: regular glass (blur under a 90% tint) with the glass ring and lift, 22pt corners.
export function MenuSurface({
  children,
  style,
}: {
  children: ReactNode;
  style: ViewStyle;
}): React.ReactElement {
  const { resolved } = useTheme();
  const radius = componentLayout.drawer.menuRadius;
  const glass = componentLayout.glassOrb;
  return (
    <View
      className="absolute"
      style={[{ borderRadius: radius, boxShadow: boxShadow.glass[resolved].ring }, style]}
    >
      <View className="overflow-hidden" style={{ borderRadius: radius }}>
        <BlurView tint="default" intensity={glass.blurIntensity.regular} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint[resolved].regular }]} />
        {children}
      </View>
    </View>
  );
}

export function MenuDivider(): React.ReactElement {
  // Overlaps the next item's top, as in the frames: items keep their 44pt pitch.
  const stroke = componentLayout.listSection.stroke;
  return <View className="bg-separator" style={{ height: stroke, marginBottom: -stroke, zIndex: 1 }} />;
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
    >
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: componentLayout.chatMenu.itemHeight, paddingHorizontal: componentLayout.chatMenu.itemPadX }}
      >
        <View className="flex-row items-center" style={{ gap: 10 }}>
          {hasCheckColumn ? (
            <View style={{ width: iconSize.lg }}>
              {isChecked && CheckIcon ? <CheckIcon size={iconSize.lg} color={tone} strokeWidth={strokeWidth.max} /> : null}
            </View>
          ) : null}
          <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-label"}>
            {label}
          </Text>
        </View>
        <Icon size={componentLayout.chatMenu.iconSize} color={tone} strokeWidth={MENU_ICON_STROKE} />
      </View>
    </Pressable>
  );
}
