// The shared notice for a chat that cannot be shown: a 64pt tile, a title, one line and a primary action, with an optional plain second one.

import React from "react";
import { Text, View } from "react-native";
import MessageSquareOff from "lucide-react-native/icons/message-square-off";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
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
  const layout = componentLayout.chatNotice;
  return (
    <View
      className="absolute items-center justify-center"
      style={{ left: layout.insetX, right: layout.insetX, top: 0, bottom: bottomInset, paddingHorizontal: layout.padX, gap: layout.gap }}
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
    </View>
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
