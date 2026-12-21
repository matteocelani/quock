// The header's trailing slot: the More | New chat capsule, or, on a chat before its first message is sent, the profile
// orb that opens Settings. The two trade places with a fade and a slight scale.

import React from "react";
import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import SquarePen from "lucide-react-native/icons/square-pen";
import { Avatar } from "@/components/ui/Avatar";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { swapEntering, swapExiting } from "@/lib/design/motion";
import {
  ContextMenu,
  type ContextMenuItem,
} from "@/lib/native/NativeContextMenu";

const HEADER = componentLayout.floatingHeader;

// The account behind the profile orb.
export interface HeaderProfile {
  name: string | undefined;
  avatarUri: string | undefined;
  onPress: () => void;
}

// The system menu More opens where it is built (iOS), and the pick it reports.
export interface HeaderMoreMenu {
  items: readonly ContextMenuItem[];
  onItemPress: (id: string) => void;
}

export interface HeaderActionsProps {
  isProfileShown: boolean;
  profile: HeaderProfile | undefined;
  isMoreOff: boolean;
  isNewChatOff: boolean;
  // Without it More calls `onMore`.
  systemMore: HeaderMoreMenu | undefined;
  onMore: () => void;
  onNewChat: () => void;
}

export function HeaderActions({
  isProfileShown,
  profile,
  isMoreOff,
  isNewChatOff,
  systemMore,
  onMore,
  onNewChat,
}: HeaderActionsProps): React.ReactElement {
  const colors = useThemeColors();
  const orbHeight = HEADER.orbHeight;
  // The first frame draws whichever applies and the header leaves at once; only swaps in between move.
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      <View
        className="items-end"
        style={{ width: HEADER.actionsWidth, height: orbHeight }}
      >
        {isProfileShown && profile !== undefined ? (
          <Animated.View
            key="profile"
            entering={swapEntering}
            exiting={swapExiting}
          >
            <GlassOrb
              variant="regular"
              isInteractive
              onPress={profile.onPress}
              borderRadius={999}
              accessibilityLabel="Settings"
              testID="header-profile"
            >
              <View
                className="items-center justify-center"
                style={{ width: orbHeight, height: orbHeight }}
              >
                <Avatar size="md" uri={profile.avatarUri} name={profile.name} />
              </View>
            </GlassOrb>
          </Animated.View>
        ) : (
          <Animated.View
            key="actions"
            entering={swapEntering}
            exiting={swapExiting}
          >
            {/* One body of glass that swells as a whole under either action; still when neither can be pressed. */}
            <GlassOrb
              variant="regular"
              isInteractive={!isMoreOff || !isNewChatOff}
              borderRadius={999}
              testID="header-actions"
            >
              <HStack style={{ width: HEADER.actionsWidth, height: orbHeight }}>
                {systemMore === undefined ? (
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
                ) : (
                  <ContextMenu
                    isPrimary
                    items={systemMore.items}
                    onItemPress={systemMore.onItemPress}
                    menuLabel="More"
                    testID="header-more"
                    style={{ width: orbHeight, height: orbHeight }}
                  >
                    <View className="flex-1 items-center justify-center">
                      <Icon icon={Ellipsis} size="orb" />
                    </View>
                  </ContextMenu>
                )}
                <View
                  style={{
                    width: HEADER.dividerWidth,
                    height: HEADER.dividerHeight,
                    backgroundColor: colors.separator,
                  }}
                />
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
          </Animated.View>
        )}
      </View>
    </LayoutAnimationConfig>
  );
}
