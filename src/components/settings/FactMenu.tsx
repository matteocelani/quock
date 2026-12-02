// Long-press on a fact: the row lifts over a blurred scrim with a menu of Copy, Edit… and Forget (red, apart).

import { BlurView } from "expo-blur";
import React from "react";
import { Pressable as RNPressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import Trash2 from "lucide-react-native/icons/trash-2";
import { MenuDivider, MenuGroupGap, MenuItem, MenuSurface } from "@/components/settings/MenuParts";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import type { AnchorRect } from "@/lib/types/geometry";

const LIFT_RADIUS = 16;
const MENU_GAP = 10;
const MENU_HEIGHT =
  componentLayout.chatMenu.itemHeight * 3 + componentLayout.chatMenu.gap + StyleSheet.hairlineWidth;

export interface FactMenuProps {
  visible: boolean;
  content: string;
  // The pressed row's window rect.
  anchor: AnchorRect;
  onClose: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onForget: () => void;
}

export function FactMenu({
  visible,
  content,
  anchor,
  onClose,
  onCopy,
  onEdit,
  onForget,
}: FactMenuProps): React.ReactElement | null {
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  if (!visible) return null;
  const inset = componentLayout.listSection.insetX;
  const below = anchor.bottom + MENU_GAP;
  const top =
    below + MENU_HEIGHT > windowHeight - insets.bottom ? anchor.top - MENU_GAP - MENU_HEIGHT : below;
  return (
    <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} testID="fact-menu">
      <BlurView tint={resolved === "dark" ? "dark" : "light"} intensity={24} style={StyleSheet.absoluteFill} />
      <RNPressable
        className="absolute inset-0 bg-scrim"
        onPress={onClose}
        accessibilityLabel="Close menu"
        style={{ opacity: 0.5 }}
      />
      <View
        className="absolute bg-surface-raised-card justify-center"
        style={{
          left: inset,
          right: inset,
          top: anchor.top,
          minHeight: anchor.bottom - anchor.top,
          paddingLeft: inset,
          paddingRight: componentLayout.listSection.rowPadRight,
          borderRadius: LIFT_RADIUS,
          shadowColor: colors.shadow,
          shadowOpacity: 0.18,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 12 },
        }}
      >
        <Text className="font-sans text-body text-label" numberOfLines={2}>
          {content}
        </Text>
      </View>
      <MenuSurface style={{ left: inset, top, width: componentLayout.chatMenu.width }}>
        <MenuItem label="Copy" icon={Copy} onPress={onCopy} />
        <MenuDivider />
        <MenuItem label="Edit…" icon={Pencil} onPress={onEdit} />
        <MenuGroupGap />
        <MenuItem label="Forget" icon={Trash2} onPress={onForget} isDanger />
      </MenuSurface>
    </View>
  );
}
