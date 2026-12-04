// The foot of the chats drawer: the whole profile row opens Settings, so there is no separate gear.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Avatar } from "@/components/ui/Avatar";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, size, strokeWidth } from "@/lib/design/tokens";
import { profileSubtitle } from "@/modules/chat/lib/profileSubtitle";

export interface ChatDrawerProfileProps {
  name: string | undefined;
  avatarUri: string | undefined;
  plan: string | undefined;
  onPress: () => void;
}

export function ChatDrawerProfile({ name, avatarUri, plan, onPress }: ChatDrawerProfileProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const layout = componentLayout.drawer;
  const displayName = name ?? "Account";
  const subtitle = profileSubtitle(plan);
  return (
    <View
      style={{
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.separator,
        paddingTop: layout.profileInset,
        paddingHorizontal: layout.profileInset,
        paddingBottom: insets.bottom,
      }}
    >
      <Pressable onPress={onPress} accessibilityLabel={`${displayName}, ${subtitle}`} testID="chats-profile">
        {/* The row lives inside: Pressable wraps its children, so a gap or padding on it would not reach them. */}
        <View
          className="flex-row items-center"
          style={{
            minHeight: layout.profileRowHeight,
            paddingLeft: layout.profilePadLeft,
            paddingRight: layout.profilePadRight,
            gap: layout.profileGap,
            borderRadius: layout.profileRadius,
          }}
        >
          <Avatar size={size.avatarDefault} uri={avatarUri} name={name} />
          <View className="flex-1" style={{ gap: layout.profileTextGap }}>
            <Text className="font-sans font-semibold text-body text-foreground" numberOfLines={1}>
              {displayName}
            </Text>
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <ChevronRight size={iconSize.lg} color={colors.labelTertiary} strokeWidth={strokeWidth.heavy} />
        </View>
      </Pressable>
    </View>
  );
}
