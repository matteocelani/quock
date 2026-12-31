// Three floating orbs (chats / model picker / More + New chat, or the profile orb on an empty chat) over the chat content
// — iOS 26 topmost-layer pattern.

import React, { useCallback, useEffect, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Cloud from "lucide-react-native/icons/cloud";
import PanelLeft from "lucide-react-native/icons/panel-left";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import { OrbButton } from "@/components/patterns/OrbButton";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { breatheEasing } from "@/lib/design/motion";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { railMetrics } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";
import {
  HeaderActions,
  type HeaderMoreMenu,
  type HeaderProfile,
} from "@/components/layout/HeaderActions";
import { isNativeContextMenuSupported } from "@/lib/native/NativeContextMenu";

const HEADER = componentLayout.floatingHeader;

export interface HeaderCapsuleAnchor {
  top: number;
  bottom: number;
  sidePad: number;
}

// Where the orb row sits, shared with the menus anchored under it so they never drift from the drawn header.
export function headerCapsuleAnchor(insetTop: number): HeaderCapsuleAnchor {
  const top = insetTop + HEADER.topGap;
  return { top, bottom: top + HEADER.orbHeight, sidePad: HEADER.sidePad };
}

// The soft accent ring around "Select model": it breathes, and holds still with Reduce Motion. The view drops it while
// the picker is open (the Model frames draw none).
function PulseRing(): React.ReactElement {
  const isReduced = useReducedMotion();
  const level = useSharedValue<number>(HEADER.pulseRest);
  useEffect(() => {
    if (isReduced) {
      cancelAnimation(level);
      level.value = HEADER.pulseRest;
      return;
    }
    level.value = withRepeat(
      withSequence(
        withTiming(HEADER.pulsePeak, { duration: HEADER.pulseDuration, easing: breatheEasing }),
        withTiming(HEADER.pulseRest, { duration: HEADER.pulseDuration, easing: breatheEasing }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(level);
  }, [isReduced, level]);
  const style = useAnimatedStyle(() => ({ opacity: level.value }));
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute rounded-full border-primary"
      style={[
        {
          top: -HEADER.pulseInset,
          right: -HEADER.pulseInset,
          bottom: -HEADER.pulseInset,
          left: -HEADER.pulseInset,
          borderWidth: HEADER.pulseWidth,
        },
        style,
      ]}
    />
  );
}

export interface FloatingHeaderViewProps {
  // The model's display name, or null when there is nothing to send to: the pill then reads "Select model".
  modelName: string | null;
  isOnDevice: boolean;
  // Apple Intelligence takes its sparkles in place of the on-device glyph (72 spec).
  isAppleIntelligence?: boolean;
  // This chat is empty (Home): New chat is dimmed, since the chat you are in is already new, and More has nothing to act on.
  isNewChat: boolean;
  // No chat to act on yet (one is being created).
  isChatPending: boolean;
  // A page with no chat under it (an unknown link): More has nothing to hold, while New chat stays live.
  hasNoChat?: boolean;
  // The picker is up: "Select model" stops calling for it, as the model sheet frames draw the pill with no ring.
  isPickerOpen?: boolean;
  // The account behind the profile orb, which stands in for More | New chat until the chat's first message is sent, a
  // draft included, and opens Settings, as the drawer's profile row does. Without it the capsule always shows.
  profile?: HeaderProfile;
  onOpenChats: () => void;
  onOpenModelPicker: () => void;
  onMore: () => void;
  // Where the system menu is built (iOS), More opens it instead, and a pick calls `onItemPress` with the item's id; on
  // iOS 26 it unfolds out of the button as one glass. Elsewhere More calls `onMore`.
  moreMenu?: HeaderMoreMenu;
  onNewChat: () => void;
}

// design: 00-components.html#Components · Header
export function FloatingHeaderView({
  modelName,
  isOnDevice,
  isAppleIntelligence = false,
  isNewChat,
  isChatPending,
  hasNoChat = false,
  isPickerOpen = false,
  profile,
  onOpenChats,
  onOpenModelPicker,
  onMore,
  moreMenu,
  onNewChat,
}: FloatingHeaderViewProps): React.ReactElement {
  const colors = useThemeColors();
  const { insets, bar, margin, sizeClass } = useDevice();
  // Beside the Duo's rail only the model pill, which has text, stays across the top; the controls stack in the rail.
  const isRail = bar.placement === "rail";
  // Cover top edge → bottom of orbs so the gradient's 0% mark lands exactly on the orb seam. insets.top adapts per device; the orb sums come from the design system.
  const capsule = headerCapsuleAnchor(insets.top);
  const headerBlurHeight = capsule.bottom;
  const orbHeight = HEADER.orbHeight;
  const isSelect = modelName === null;
  // The name never wraps. The pill stays centred while it fits; a longer one takes the leading slot, up to HEADER.gap
  // from the Chats orb (the trailing control never gives way), and only past that room is it cut.
  const [rowWidth, setRowWidth] = useState<number>(0);
  const handleRowLayout = useCallback((e: LayoutChangeEvent): void => setRowWidth(e.nativeEvent.layout.width), []);
  const leadingMinWidth = bar.leading === "none" ? 0 : orbHeight;
  const pillMaxWidth =
    rowWidth > 0
      ? isRail ? rowWidth : rowWidth - leadingMinWidth - HEADER.actionsWidth - HEADER.gap * 2
      : undefined;
  const isNewChatOff = isChatPending || isNewChat;
  // The chat starts with its first message, not its first keystroke, and the rule holds beside a tiled sidebar too.
  const isProfileShown = profile !== undefined && isNewChat;
  const isMoreOff = isChatPending || hasNoChat || isNewChat;
  const systemMore =
    isNativeContextMenuSupported && !isMoreOff ? moreMenu : undefined;
  // The leading slot stays empty while a tiled sidebar shows the chats beside the page.
  const chatsOrb =
    bar.leading === "none" ? null : (
      <OrbButton icon={PanelLeft} onPress={onOpenChats} accessibilityLabel={bar.leading === "toggle" ? "Show sidebar" : "Open chats"} testID="header-menu" />
    );
  const actions = (
    <HeaderActions
      isProfileShown={isProfileShown}
      profile={profile}
      isMoreOff={isMoreOff}
      isNewChatOff={isNewChatOff}
      systemMore={systemMore}
      onMore={onMore}
      onNewChat={onNewChat}
      isVertical={isRail}
    />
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
        paddingTop: capsule.top,
        paddingLeft: margin,
        paddingRight: margin,
        zIndex: zLayer.header,
      }}
    >
      {/* Sits INSIDE the safe-area-top + the orb row's topGap: total blur at the screen edge, gone exactly at the orb seam.
          The wash is solid under the status bar, as the frames hide the thread there, and fades across the orb row. */}
      <ScrollEdgeBlur
        edge="top"
        height={headerBlurHeight}
        intensity={componentLayout.scrollEdgeBlur.intensity}
        fade={{ color: colors.background, height: insets.top + HEADER.height, solid: insets.top }}
      />
      <HStack justify={isRail ? "center" : "between"} gap={HEADER.gap} onLayout={handleRowLayout}>
        {isRail ? null : (
          <View className="shrink items-start" style={{ width: HEADER.actionsWidth, minWidth: leadingMinWidth }}>
            {chatsOrb}
          </View>
        )}
        <View>
          {/* design: 20-conversation.html#Conversation · no model */}
          {/* design: 30-model.html#Model · first run */}
          {isSelect && !isPickerOpen ? <PulseRing /> : null}
          <GlassOrb
            variant="regular"
            isInteractive
            onPress={onOpenModelPicker}
            accessibilityLabel={modelName === null ? "Select model" : `Model, ${modelName}`}
            testID="header-model"
          >
            <HStack
              style={{
                height: orbHeight,
                maxWidth: pillMaxWidth,
                gap: HEADER.pill.gap,
                paddingLeft: HEADER.pill.padLeft,
                paddingRight: HEADER.pill.padRight,
              }}
            >
              <Icon icon={isSelect ? CircleDashed : isAppleIntelligence ? Sparkles : isOnDevice ? Smartphone : Cloud} size="lg" tone="muted" />
              {/* A bar keeps its size at every text size (HIG); the label is the bar's, not the page's. */}
              <Text variant="callout" weight="medium" cap="fixed" className="shrink" numberOfLines={1}>
                {modelName ?? "Select model"}
              </Text>
              <Icon icon={ChevronDown} size="lg" color={colors.labelTertiary} />
            </HStack>
          </GlassOrb>
        </View>
        {isRail ? null : actions}
      </HStack>
      {isRail ? (
        <View
          pointerEvents="box-none"
          className="absolute items-center"
          style={{
            top: railMetrics.controlsTop[sizeClass],
            right: railMetrics.trailing - bar.railWidth,
            width: bar.railWidth - railMetrics.trailing,
            gap: railMetrics.controlsGap,
          }}
        >
          {chatsOrb}
          {actions}
        </View>
      ) : null}
    </View>
  );
}
