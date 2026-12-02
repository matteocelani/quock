// Long-press menu for a chat row in the drawer: Pin, Rename and Share, then Delete Chat set apart in red.

import React from "react";
import { Pressable as RNPressable, StyleSheet, Text, View } from "react-native";
import Pencil from "lucide-react-native/icons/pencil";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";

export interface ChatRowMenuAnchor {
  // Window-space top and height of the pressed row, minus the panel's own offset.
  top: number;
  height: number;
}

export interface ChatRowMenuProps {
  isPinned: boolean;
  anchor: ChatRowMenuAnchor;
  // Height of the panel, to flip the menu above the row when there is no room below it.
  containerHeight: number;
  onClose: () => void;
  onPin: () => void;
  onRename: () => void;
  onShare: () => void;
  onDelete: () => void;
}

interface MenuItemProps {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isDanger?: boolean;
}

function MenuItem({ label, icon: Icon, onPress, isDanger = false }: MenuItemProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      className="flex-row items-center justify-between px-4"
      style={{ minHeight: componentLayout.chatMenu.itemHeight }}
    >
      <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-label"}>
        {label}
      </Text>
      <Icon size={iconSize.md} color={isDanger ? colors.destructive : colors.label} strokeWidth={strokeWidth.bold} />
    </Pressable>
  );
}

// Four 44pt rows and the 8pt gap before Delete.
const MENU_HEIGHT = componentLayout.chatMenu.itemHeight * 4 + 8 + StyleSheet.hairlineWidth * 2;

export function ChatRowMenu({
  isPinned,
  anchor,
  containerHeight,
  onClose,
  onPin,
  onRename,
  onShare,
  onDelete,
}: ChatRowMenuProps): React.ReactElement {
  const colors = useThemeColors();
  const gap = componentLayout.chatMenu.gap;
  const below = anchor.top + anchor.height + gap;
  const top = below + MENU_HEIGHT > containerHeight ? Math.max(gap, anchor.top - gap - MENU_HEIGHT) : below;
  return (
    <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} testID="chat-row-menu">
      <RNPressable className="absolute inset-0 bg-scrim" onPress={onClose} accessibilityLabel="Close menu" />
      <View
        className="absolute overflow-hidden rounded-3xl bg-surface-raised-card"
        style={{
          top,
          left: componentLayout.drawer.rowInset,
          width: componentLayout.chatMenu.width,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        }}
      >
        <MenuItem label={isPinned ? "Unpin" : "Pin"} icon={isPinned ? PinOff : Pin} onPress={onPin} />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
        <MenuItem label="Rename…" icon={Pencil} onPress={onRename} />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
        <MenuItem label="Share…" icon={ShareIcon} onPress={onShare} />
        <View className="bg-fill-tertiary" style={{ height: 8 }} />
        <MenuItem label="Delete Chat" icon={Trash2} onPress={onDelete} isDanger />
      </View>
    </View>
  );
}
