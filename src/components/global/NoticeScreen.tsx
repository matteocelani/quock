// The shared empty/error template of the System frames: a tile icon, a title, one line and one primary action, centred.

import React from "react";
import { Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { noticeScreen, strokeWidth } from "@/lib/design/tokens";

export interface NoticeScreenProps {
  icon: LucideIcon;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}

export function NoticeScreen({
  icon: Icon,
  title,
  body,
  actionLabel,
  onAction,
}: NoticeScreenProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="flex-1 items-center justify-center bg-background"
      style={{ paddingHorizontal: noticeScreen.padX, gap: noticeScreen.gap }}
    >
      <View
        className="items-center justify-center bg-fill-secondary"
        style={{
          width: noticeScreen.tile,
          height: noticeScreen.tile,
          borderRadius: noticeScreen.tileRadius,
        }}
      >
        <Icon size={noticeScreen.iconSize} color={colors.labelSecondary} strokeWidth={strokeWidth.medium} />
      </View>
      <View className="items-center" style={{ gap: noticeScreen.textGap }}>
        <Text className="font-sans text-title-3 font-semibold text-foreground text-center">{title}</Text>
        <Text className="font-sans text-body text-label-secondary text-center">{body}</Text>
      </View>
      <View style={{ marginTop: noticeScreen.actionTop }}>
        <Button variant="primary" size="lg" onPress={onAction}>
          {actionLabel}
        </Button>
      </View>
    </View>
  );
}
