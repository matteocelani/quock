// The System frames' full-screen notice (storage error, link can't be opened): the chat notice template on a page.

import React from "react";
import { View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { ChatNotice } from "@/components/chat/ChatNotice";

export interface NoticeScreenProps {
  icon: LucideIcon;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
  // The header's height when one floats over the notice.
  topInset?: number;
}

export function NoticeScreen({
  icon,
  title,
  body,
  actionLabel,
  onAction,
  topInset = 0,
}: NoticeScreenProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background">
      <ChatNotice
        icon={icon}
        title={title}
        message={body}
        primary={{ label: actionLabel, onPress: onAction }}
        topInset={topInset}
      />
    </View>
  );
}
