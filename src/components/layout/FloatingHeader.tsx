// Three floating orbs (hamburger / model picker / avatar) over the chat content — iOS 26 topmost-layer pattern.

import React, { useCallback } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Cloud from "lucide-react-native/icons/cloud";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import PanelLeft from "lucide-react-native/icons/panel-left";
import Smartphone from "lucide-react-native/icons/smartphone";
import SquarePen from "lucide-react-native/icons/square-pen";
import X from "lucide-react-native/icons/x";
import type { SharedValue } from "react-native-reanimated";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { ScrollEdgeBlur } from "@/components/ui/ScrollEdgeBlur";
import { IconSwap } from "@/components/ui/IconSwap";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { Pressable } from "@/components/ui/Pressable";
import { useUIStore } from "@/lib/stores/ui.store";
import type { ChatId } from "@/lib/types/ids";

export interface FloatingHeaderProps {
  // The drawer's own 0 → 1, read (never written) so the menu glyph crosses to the close glyph in step with the page —
  // including mid-drag, when no state has flipped yet.
  drawerProgress: SharedValue<number>;
  // The open chat, or null while one is being created: the orbs outlive the screen under them, so the badge falls back
  // to the global default — which is the model that chat is about to be born with anyway.
  chatId: ChatId | null;
  onNewChat: () => void;
}

export function FloatingHeader({
  chatId,
  drawerProgress,
  onNewChat,
}: FloatingHeaderProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // Cover top edge → bottom of orbs so the gradient's 0% mark lands exactly on the orb seam. insets.top adapts per device; the orb sums come from the design system.
  const headerBlurHeight =
    insets.top +
    componentLayout.floatingHeader.topGap +
    componentLayout.floatingHeader.orbHeight;
  const openChatHistory = useUIStore((s) => s.openChatHistory);
  const closeChatHistory = useUIStore((s) => s.closeChatHistory);
  // The orbs stay put while the screen slides out from under them, so this one has to say which way it now points.
  const isDrawerOpen = useUIStore((s) => s.chatHistoryOpen);
  // On the chats page the badge must read the DEFAULT, not the pin of the conversation hidden behind the panel: that
  // chat is pinned from its first send, so it would keep naming its own model while the picker changed a different one.
  const { model } = useChatModel(isDrawerOpen ? null : chatId);
  const openModelPicker = useUIStore((s) => s.openModelPicker);
  const openModelPickerAsDefault = useUIStore((s) => s.openModelPickerAsDefault);
  const openChatMenu = useUIStore((s) => s.openChatMenu);
  const orbHeight = componentLayout.floatingHeader.orbHeight;
  const modelName = model ? formatModelName(model.name) : "Select model";
  const onHamburger = useCallback(
    () => (isDrawerOpen ? closeChatHistory() : openChatHistory()),
    [isDrawerOpen, closeChatHistory, openChatHistory],
  );
  // On the chats page there is no conversation to pin a model to, so the pick moves the default instead.
  const onModel = useCallback(
    () => (isDrawerOpen ? openModelPickerAsDefault() : openModelPicker()),
    [isDrawerOpen, openModelPickerAsDefault, openModelPicker],
  );
  return (
    <View
      // `box-none` lets taps fall through to the MessageList wherever an orb isn't covering the screen.
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        paddingTop: insets.top + componentLayout.floatingHeader.topGap,
        paddingLeft: componentLayout.floatingHeader.sidePad,
        paddingRight: componentLayout.floatingHeader.sidePad,
        zIndex: zLayer.header,
      }}
    >
      {/* Sits INSIDE the safe-area-top + the orb row's topGap: total blur at the screen edge, gone exactly at the orb seam. */}
      <ScrollEdgeBlur
        edge="top"
        height={headerBlurHeight}
        intensity={componentLayout.scrollEdgeBlur.intensity}
      />
      <View className="flex-row items-center justify-between">
        <View className="items-start" style={{ width: componentLayout.floatingHeader.actionsWidth }}>
        <GlassOrb
          variant="regular"
          interactive
          onPress={onHamburger}
          borderRadius={999}
          accessibilityLabel={isDrawerOpen ? "Close chats" : "Open chats"}
          testID="header-menu"
        >
          {/* Exact 44pt orb boxes from the token — w-11/h-11 render 38.5px under the 14px rem, under-shooting the HIG tap target and the blur-seam math. */}
          <View
            className="items-center justify-center"
            style={{
              width: componentLayout.floatingHeader.orbHeight,
              height: componentLayout.floatingHeader.orbHeight,
            }}
          >
            <IconSwap
              progress={drawerProgress}
              size={iconSize.xl}
              first={
                <PanelLeft
                  size={iconSize.xl}
                  color={colors.foreground}
                  strokeWidth={strokeWidth.regular}
                />
              }
              second={
                <X
                  size={iconSize.xl}
                  color={colors.foreground}
                  strokeWidth={strokeWidth.regular}
                />
              }
            />
          </View>
        </GlassOrb>
        </View>
        <GlassOrb
          variant="regular"
          interactive
          onPress={onModel}
          borderRadius={999}
          accessibilityLabel="Choose a model"
          testID="header-model"
        >
          <View
            className="flex-row items-center px-4"
            style={{ height: componentLayout.floatingHeader.orbHeight, maxWidth: componentLayout.floatingHeader.pillMaxWidth }}
          >
            <View className="mr-2">
              {model?.isOnDevice ? (
                <Smartphone size={iconSize.md} color={colors.mutedForeground} strokeWidth={strokeWidth.bold} />
              ) : (
                <Cloud size={iconSize.md} color={colors.mutedForeground} strokeWidth={strokeWidth.bold} />
              )}
            </View>
            <Text
              className="shrink font-sans text-callout text-foreground font-medium"
              numberOfLines={1}
            >
              {modelName}
            </Text>
            <View className="ml-1.5">
              <ChevronDown
                size={iconSize.md}
                color={colors.mutedForeground}
                strokeWidth={strokeWidth.bold}
              />
            </View>
          </View>
        </GlassOrb>
        <GlassOrb variant="regular" borderRadius={999} testID="header-actions">
          <View className="flex-row items-center" style={{ width: componentLayout.floatingHeader.actionsWidth, height: orbHeight }}>
            <Pressable
              onPress={openChatMenu}
              disabled={chatId === null}
              accessibilityLabel="More"
              testID="header-more"
              className={chatId === null ? "items-center justify-center opacity-40" : "items-center justify-center"}
              style={{ width: orbHeight, height: orbHeight }}
            >
              <Ellipsis size={iconSize.xl} color={colors.foreground} strokeWidth={strokeWidth.regular} />
            </Pressable>
            <View className="bg-separator" style={{ width: 0.5, height: componentLayout.floatingHeader.dividerHeight }} />
            <Pressable
              onPress={onNewChat}
              disabled={chatId === null}
              accessibilityLabel="New chat"
              testID="header-new-chat"
              className={chatId === null ? "items-center justify-center opacity-40" : "items-center justify-center"}
              style={{ width: orbHeight, height: orbHeight }}
            >
              <SquarePen size={iconSize.lg} color={colors.foreground} strokeWidth={strokeWidth.regular} />
            </Pressable>
          </View>
        </GlassOrb>
      </View>
    </View>
  );
}
