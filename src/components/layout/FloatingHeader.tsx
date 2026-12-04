// Three floating orbs (chats / model picker / More + New chat) over the chat content — iOS 26 topmost-layer pattern.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Cloud from "lucide-react-native/icons/cloud";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import PanelLeft from "lucide-react-native/icons/panel-left";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import SquarePen from "lucide-react-native/icons/square-pen";
import { OrbButton } from "@/components/patterns/OrbButton";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { APPLE_INTELLIGENCE_LABEL, isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useIsNewChat } from "@/modules/chat/hooks/useIsNewChat";
import { Pressable } from "@/components/ui/Pressable";
import { useUIStore } from "@/lib/stores/ui.store";
import type { ChatId } from "@/lib/types/ids";

const HEADER = componentLayout.floatingHeader;
const PULSE_MS = 1100;
const PULSE_PEAK = 0.6;

// The soft accent ring around "Select model": it breathes, and holds still with Reduce Motion. The view drops it while
// the picker is open (the Model frames draw none).
function PulseRing(): React.ReactElement {
  const colors = useThemeColors();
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
        withTiming(PULSE_PEAK, { duration: PULSE_MS, easing: Easing.inOut(Easing.quad) }),
        withTiming(HEADER.pulseRest, { duration: PULSE_MS, easing: Easing.inOut(Easing.quad) }),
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
      style={[
        {
          position: "absolute",
          top: -HEADER.pulseInset,
          right: -HEADER.pulseInset,
          bottom: -HEADER.pulseInset,
          left: -HEADER.pulseInset,
          borderRadius: 999,
          borderWidth: HEADER.pulseWidth,
          borderColor: colors.primary,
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
  // This chat is empty (Home): New chat is dimmed, since the chat you are in is already new.
  isNewChat: boolean;
  // No chat to act on yet (one is being created).
  isChatPending: boolean;
  // A page with no chat under it (an unknown link): More has nothing to hold, while New chat stays live.
  hasNoChat?: boolean;
  // The picker is up: "Select model" stops calling for it, as the model sheet frames draw the pill with no ring.
  isPickerOpen?: boolean;
  onOpenChats: () => void;
  onOpenModelPicker: () => void;
  onMore: () => void;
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
  onOpenChats,
  onOpenModelPicker,
  onMore,
  onNewChat,
}: FloatingHeaderViewProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // Cover top edge → bottom of orbs so the gradient's 0% mark lands exactly on the orb seam. insets.top adapts per device; the orb sums come from the design system.
  const headerBlurHeight = insets.top + HEADER.topGap + HEADER.orbHeight;
  const orbHeight = HEADER.orbHeight;
  const isSelect = modelName === null;
  // A name made of words ("Apple Intelligence") wraps onto a second line at the 190pt cap, as the frames draw it; a
  // model tag has none and is cut instead.
  const hasWordBreak = modelName !== null && /\s/.test(modelName.trim());
  const isNewChatOff = isChatPending || isNewChat;
  const isMoreOff = isChatPending || hasNoChat;
  return (
    <View
      // `box-none` lets taps fall through to the MessageList wherever an orb isn't covering the screen.
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        paddingTop: insets.top + HEADER.topGap,
        paddingLeft: HEADER.sidePad,
        paddingRight: HEADER.sidePad,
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
      <HStack justify="between">
        <View className="items-start" style={{ width: HEADER.actionsWidth }}>
          <OrbButton icon={PanelLeft} onPress={onOpenChats} accessibilityLabel="Open chats" testID="header-menu" />
        </View>
        <View>
          {/* design: 20-conversation.html#Conversation · no model */}
          {/* design: 30-model.html#Model · first run */}
          {isSelect && !isPickerOpen ? <PulseRing /> : null}
          <GlassOrb
            variant="regular"
            isInteractive
            onPress={onOpenModelPicker}
            borderRadius={999}
            accessibilityLabel={modelName === null ? "Select model" : `Model, ${modelName}`}
            testID="header-model"
          >
            <HStack
              style={{
                height: orbHeight,
                maxWidth: HEADER.pillMaxWidth,
                gap: HEADER.pill.gap,
                paddingLeft: HEADER.pill.padLeft,
                paddingRight: HEADER.pill.padRight,
              }}
            >
              <Icon icon={isSelect ? CircleDashed : isAppleIntelligence ? Sparkles : isOnDevice ? Smartphone : Cloud} size="lg" tone="muted" />
              {/* A bar keeps its size at every text size (HIG); the label is the bar's, not the page's. */}
              <Text variant="callout" weight="medium" cap="fixed" className="shrink" numberOfLines={hasWordBreak ? 2 : 1}>
                {modelName ?? "Select model"}
              </Text>
              <Icon icon={ChevronDown} size="lg" color={colors.labelTertiary} />
            </HStack>
          </GlassOrb>
        </View>
        <GlassOrb variant="regular" borderRadius={999} testID="header-actions">
          <HStack style={{ width: HEADER.actionsWidth, height: orbHeight }}>
            <Pressable
              onPress={onMore}
              isDisabled={isMoreOff}
              accessibilityLabel="More"
              testID="header-more"
              className="items-center justify-center"
              style={{ width: orbHeight, height: orbHeight }}
            >
              <Icon icon={Ellipsis} size="orb" />
            </Pressable>
            <View style={{ width: HEADER.dividerWidth, height: HEADER.dividerHeight, backgroundColor: colors.separator }} />
            <Pressable
              onPress={onNewChat}
              isDisabled={isNewChatOff}
              accessibilityLabel="New chat"
              testID="header-new-chat"
              className="items-center justify-center"
              style={{ width: orbHeight, height: orbHeight }}
            >
              <Icon icon={SquarePen} size="xl" />
            </Pressable>
          </HStack>
        </GlassOrb>
      </HStack>
    </View>
  );
}

export interface FloatingHeaderProps {
  // The open chat, or null while one is being created: the orbs outlive the screen under them, so the badge falls back
  // to the global default — which is the model that chat is about to be born with anyway.
  chatId: ChatId | null;
  onNewChat: () => void;
}

export function FloatingHeader({ chatId, onNewChat }: FloatingHeaderProps): React.ReactElement {
  const openChatHistory = useUIStore((s) => s.openChatHistory);
  const openModelPicker = useUIStore((s) => s.openModelPicker);
  // With the chats open no conversation is in focus, so the pill picks the default model instead (80 spec).
  const openModelPickerAsDefault = useUIStore((s) => s.openModelPickerAsDefault);
  const isDrawerOpen = useUIStore((s) => s.chatHistoryOpen);
  const isPickerOpen = useUIStore((s) => s.modelPickerOpen);
  const openChatMenu = useUIStore((s) => s.openChatMenu);
  const { model } = useChatModel(chatId);
  const isNewChat = useIsNewChat(chatId);
  const isApple = model !== null && isAppleIntelligenceModel(model.name);
  return (
    <FloatingHeaderView
      modelName={model ? (isApple ? APPLE_INTELLIGENCE_LABEL : formatModelName(model.name)) : null}
      isOnDevice={model?.isOnDevice === true}
      isAppleIntelligence={isApple}
      isNewChat={isNewChat}
      isChatPending={chatId === null}
      isPickerOpen={isPickerOpen}
      onOpenChats={openChatHistory}
      onOpenModelPicker={isDrawerOpen ? openModelPickerAsDefault : openModelPicker}
      onMore={openChatMenu}
      onNewChat={onNewChat}
    />
  );
}
