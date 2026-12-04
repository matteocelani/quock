// The shared notice for a chat that cannot be shown: a 64pt tile, a title, one line and a primary action, with an optional plain second one.

import React from "react";
import { ScrollView, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  // Room the header takes over the notice, so a notice that scrolls at large sizes starts below it.
  topInset?: number;
  testID?: string;
}

export function ChatNotice({ icon: Icon, title, message, primary, secondary, bottomInset = 0, topInset = 0, testID }: ChatNoticeProps): React.ReactElement {
  const colors = useThemeColors();
  const layout = componentLayout.chatNotice;
  // The same room above and below keeps the notice centred on the screen, as drawn, and clear of both system bars.
  const insets = useSafeAreaInsets();
  const edgeRoom = Math.max(insets.top, insets.bottom, topInset);
  // Centred like the frames; at accessibility sizes the notice outgrows the screen, so it scrolls instead of clipping.
  return (
    <ScrollView
      className="absolute"
      style={{ left: layout.insetX, right: layout.insetX, top: 0, bottom: bottomInset }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: layout.padX,
        paddingVertical: edgeRoom,
        gap: layout.gap,
      }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      testID={testID}
    >
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: layout.tileSize, height: layout.tileSize, borderRadius: layout.tileRadius }}
      >
        <Icon size={layout.iconSize} color={colors.labelSecondary} strokeWidth={strokeWidth.medium} />
      </View>
      <View className="self-stretch" style={{ gap: layout.textGap }}>
        <Text className="font-sans font-semibold text-title-3 text-foreground text-center">{title}</Text>
        <Text className="font-sans text-body text-label-secondary text-center">{message}</Text>
      </View>
      <View className="items-center" style={{ gap: layout.actionsGap, marginTop: layout.actionsTop }}>
        <Button variant="primary" size="lg" onPress={primary.onPress} testID="chat-notice-primary">
          {/* The frame pads this button 28pt a side; the large size already carries its own. */}
          <View style={{ paddingHorizontal: layout.actionPadX - componentLayout.button.largePaddingX }}>
            <Text className="font-sans font-semibold text-body text-primary-foreground">{primary.label}</Text>
          </View>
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
