// The foot of the chats drawer: the whole profile row opens Settings, so there is no separate gear.

import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Avatar } from "@/components/ui/Avatar";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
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
        <HStack
          gap={layout.profileGap}
          style={{
            minHeight: layout.profileRowHeight,
            paddingLeft: layout.profilePadLeft,
            paddingRight: layout.profilePadRight,
            borderRadius: layout.profileRadius,
          }}
        >
          <Avatar size="md" uri={avatarUri} name={name} />
          <View className="flex-1" style={{ gap: layout.profileTextGap }}>
            <Text weight="semibold" numberOfLines={1}>
              {displayName}
            </Text>
            <Text variant="footnote" tone="muted" numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <Icon icon={ChevronRight} size="lg" stroke="heavy" color={colors.labelTertiary} />
        </HStack>
      </Pressable>
    </View>
  );
}
