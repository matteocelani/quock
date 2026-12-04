// The shared notice for a chat that cannot be shown: a 64pt tile, a title, one line and a primary action, with an optional plain second one.

import React from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MessageSquareOff from "lucide-react-native/icons/message-square-off";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";

export interface ChatNoticeAction {
  label: string;
  onPress: () => void;
}

export interface ChatNoticeProps {
  icon: LucideIcon;
  title: string;
  message: string;
  primary: ChatNoticeAction;
  secondary?: ChatNoticeAction;
  // Room kept clear at the bottom when the composer stays on screen.
  bottomInset?: number;
  testID?: string;
}

export function ChatNotice({ icon: Icon, title, message, primary, secondary, bottomInset = 0, testID }: ChatNoticeProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const isLargeText = useIsLargeText();
  const layout = componentLayout.chatNotice;
  return (
    // Centred on the screen; at accessibility sizes it scrolls instead, starting clear of the header orbs.
    <ScrollView
      className="absolute"
      style={{ left: layout.insetX, right: layout.insetX, top: 0, bottom: bottomInset }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: layout.padX,
        paddingTop: isLargeText ? insets.top + componentLayout.floatingHeader.height : 0,
        gap: layout.gap,
      }}
      showsVerticalScrollIndicator={false}
      testID={testID}
    >
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: layout.tileSize, height: layout.tileSize, borderRadius: layout.tileRadius }}
      >
        <Icon size={layout.iconSize} color={colors.labelSecondary} strokeWidth={strokeWidth.medium} />
      </View>
      <View className="items-center" style={{ gap: layout.textGap }}>
        <Text className="font-sans font-semibold text-title-3 text-foreground text-center" accessibilityRole="header">
          {title}
        </Text>
        <Text className="font-sans text-body text-label-secondary text-center">{message}</Text>
      </View>
      <View className="items-center" style={{ gap: layout.actionsGap, marginTop: layout.actionsTop }}>
        <Button variant="primary" size="lg" paddingX={layout.actionPadX} onPress={primary.onPress} testID="chat-notice-primary">
          {primary.label}
        </Button>
        {secondary !== undefined ? (
          <Button variant="plain" size="nav" onPress={secondary.onPress} testID="chat-notice-secondary">
            {secondary.label}
          </Button>
        ) : null}
      </View>
    </ScrollView>
  );
}

export interface ChatUnavailableNoticeProps {
  onNewChat: () => void;
}

// An empty chat id, or a link to a chat that was deleted or lives on another device: the way forward is a new chat.
// design: 70-system.html#System · chat unavailable
export function ChatUnavailableNotice({ onNewChat }: ChatUnavailableNoticeProps): React.ReactElement {
  return (
    <ChatNotice
      icon={MessageSquareOff}
      title="This chat isn’t available"
      message="It may have been deleted, or the link is incomplete."
      primary={{ label: "New Chat", onPress: onNewChat }}
      testID="chat-unavailable"
    />
  );
}
