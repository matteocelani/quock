// The System frames' full-screen notice (storage error, link can't be opened): a screen StateView on the page.

import React from "react";
import { View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { StateView } from "@/components/patterns/StateView";

export interface NoticeScreenProps {
  icon: LucideIcon;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}

export function NoticeScreen({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: NoticeScreenProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background">
      <StateView
        layout="screen"
        icon={icon}
        title={title}
        message={body}
        actions={[{ label: actionLabel, onPress: onAction }]}
      />
    </View>
  );
}
