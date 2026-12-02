// Long-press on a chat row: the page blurs and dims, the row lifts as a preview and the menu opens beneath it — Pin, Rename and Share, then Delete Chat set apart in red.

import { BlurView } from "expo-blur";
import React, { useEffect, useRef } from "react";
import { Modal, Pressable as RNPressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Pencil from "lucide-react-native/icons/pencil";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { surfaceSpring } from "@/lib/design/motion";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, strokeWidth } from "@/lib/design/tokens";
import type { ChatRowFrame } from "@/components/chat/ChatRow";

export interface ChatRowMenuTarget {
  title: string;
  isPinned: boolean;
  frame: ChatRowFrame;
}

export interface ChatRowMenuProps {
  // Null while closed; the last target stays drawn through the fade-out.
  target: ChatRowMenuTarget | null;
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
    <RNPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ opacity: pressed ? componentLayout.chatMenu.pressedOpacity : 1 })}
    >
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: componentLayout.chatMenu.itemHeight, paddingHorizontal: componentLayout.chatMenu.itemPadX }}
      >
        <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-foreground"}>
          {label}
        </Text>
        <Icon size={componentLayout.chatMenu.iconSize} color={isDanger ? colors.destructive : colors.foreground} strokeWidth={strokeWidth.bold} />
      </View>
    </RNPressable>
  );
}

// Three 44pt rows, the 8pt band, then Delete Chat.
const MENU_HEIGHT = componentLayout.chatMenu.itemHeight * 4 + componentLayout.drawer.menuGroupGap + StyleSheet.hairlineWidth * 2;

export function ChatRowMenu({ target, onClose, onPin, onRename, onShare, onDelete }: ChatRowMenuProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Kept through the Modal's fade-out, when `target` is already null.
  const shownRef = useRef<ChatRowMenuTarget | null>(target);
  if (target !== null) shownRef.current = target;
  const shown = shownRef.current;
  const scale = useSharedValue(componentLayout.chatMenu.scaleFrom);
  useEffect(() => {
    scale.value = target !== null ? withSpring(1, surfaceSpring) : componentLayout.chatMenu.scaleFrom;
  }, [scale, target]);
  const menuStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (shown === null) return <View />;
  const layout = componentLayout.drawer;
  const liftedHeight = Math.max(shown.frame.height, layout.previewMinHeight);
  const liftedTop = shown.frame.y - (liftedHeight - shown.frame.height) / 2;
  const below = liftedTop + liftedHeight + layout.previewMenuGap;
  const isFlipped = below + MENU_HEIGHT > windowHeight - insets.bottom;
  const menuTop = isFlipped ? liftedTop - layout.previewMenuGap - MENU_HEIGHT : below;
  return (
    <Modal visible={target !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1" testID="chat-row-menu">
        <RNPressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close menu">
          <BlurView intensity={layout.menuBlur} tint="default" className="absolute inset-0" />
          <View className="absolute inset-0" style={{ backgroundColor: colors.scrimSheet }} />
        </RNPressable>
        <View
          className="absolute flex-row items-center bg-surface-raised-card"
          style={{
            left: shown.frame.x - layout.rowInset,
            width: shown.frame.width,
            top: liftedTop,
            minHeight: liftedHeight,
            paddingHorizontal: layout.rowPadX,
            borderRadius: layout.rowRadius,
            boxShadow: boxShadow.liftedRow,
          }}
        >
          <Text className="flex-1 font-sans text-body text-foreground" numberOfLines={1}>
            {shown.title}
          </Text>
        </View>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: layout.rowInset,
              top: menuTop,
              width: componentLayout.chatMenu.width,
              // Opens out of the row it belongs to: from the top-left under it, or the bottom-left when flipped above.
              transformOrigin: isFlipped ? "0% 100%" : "0% 0%",
            },
            menuStyle,
          ]}
        >
          <GlassOrb variant="regular" borderRadius={layout.menuRadius}>
            <MenuItem label={shown.isPinned ? "Unpin" : "Pin"} icon={shown.isPinned ? PinOff : Pin} onPress={onPin} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
            <MenuItem label="Rename…" icon={Pencil} onPress={onRename} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
            <MenuItem label="Share…" icon={ShareIcon} onPress={onShare} />
            <View className="bg-fill-tertiary" style={{ height: layout.menuGroupGap }} />
            <MenuItem label="Delete Chat" icon={Trash2} onPress={onDelete} isDanger />
          </GlassOrb>
        </Animated.View>
      </View>
    </Modal>
  );
}
