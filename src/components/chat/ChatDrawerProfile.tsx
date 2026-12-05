// The foot of the chats drawer: the whole profile row opens Settings, so there is no separate gear.

import React from "react";
import { StyleSheet, View } from "react-native";
import { useDevice } from "@/lib/device/DeviceProvider";
import { Row } from "@/components/patterns/Row";
import { Avatar } from "@/components/ui/Avatar";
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
  const { insets } = useDevice();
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
      <Row
        preset="profile"
        leading={<Avatar size="md" uri={avatarUri} name={name} />}
        label={displayName}
        subtitle={subtitle}
        onPress={onPress}
        testID="chats-profile"
      />
    </View>
  );
}
