// The header's trailing slot: one glass that is the profile orb on a chat before its first message is sent, opening
// Settings, and grows into the More | New chat capsule after it. The faces trade places inside the glass.

import clsx from "clsx";
import React, { useEffect } from "react";
import { View, type ViewProps } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import SquarePen from "lucide-react-native/icons/square-pen";
import { Avatar } from "@/components/ui/Avatar";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { useSwap } from "@/components/ui/useSwap";
import { componentLayout } from "@/lib/design/tokens";
import { surfaceSpring } from "@/lib/design/motion";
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
  // Stacked in the Duo's rail: New chat over More, in one upright capsule.
  isVertical?: boolean;
}

// A face hidden behind the other takes no touch and leaves the accessibility tree.
function faceProps(
  isShown: boolean,
): Pick<
  ViewProps,
  "pointerEvents" | "accessibilityElementsHidden" | "importantForAccessibility"
> {
  return {
    pointerEvents: isShown ? "auto" : "none",
    accessibilityElementsHidden: !isShown,
    importantForAccessibility: isShown ? "auto" : "no-hide-descendants",
  };
}

export function HeaderActions({
  isProfileShown,
  profile,
  isMoreOff,
  isNewChatOff,
  systemMore,
  onMore,
  onNewChat,
  isVertical = false,
}: HeaderActionsProps): React.ReactElement {
  const orbHeight = HEADER.orbHeight;
  const isProfile = isProfileShown && profile !== undefined;
  const { first: profileStyle, second: actionsStyle } = useSwap(!isProfile);
  // The glass starts at its own width, so nothing plays on the first frame; after that it grows and shrinks with the swap.
  const length = useSharedValue<number>(
    isProfile ? orbHeight : HEADER.actionsWidth,
  );
  useEffect(() => {
    length.value = withSpring(
      isProfile ? orbHeight : HEADER.actionsWidth,
      surfaceSpring,
    );
  }, [isProfile, orbHeight, length]);
  const isUpright = useSharedValue<boolean>(isVertical);
  useEffect(() => {
    isUpright.value = isVertical;
  }, [isUpright, isVertical]);
  const sizeStyle = useAnimatedStyle(() =>
    isUpright.value ? { width: orbHeight, height: length.value } : { width: length.value, height: orbHeight },
  );
  const capsule = isVertical
    ? { width: orbHeight, height: HEADER.actionsWidth }
    : { width: HEADER.actionsWidth, height: orbHeight };
  return (
    <View
      className="items-end"
      style={capsule}
    >
      {/* One body of glass that swells as a whole under whatever it holds; still when nothing in it can be pressed. */}
      <GlassOrb
        variant="regular"
        isInteractive={isProfile || !isMoreOff || !isNewChatOff}
        testID="header-actions"
      >
        <Animated.View style={sizeStyle}>
          {profile !== undefined ? (
            <Animated.View
              {...faceProps(isProfile)}
              className="absolute right-0 top-0"
              style={profileStyle}
            >
              <Pressable
                onPress={profile.onPress}
                // Hidden, it stays mounted: disabled so a keyboard cannot reach it either.
                isDisabled={!isProfile}
                accessibilityLabel="Settings"
                testID="header-profile"
                className="items-center justify-center"
                style={{ width: orbHeight, height: orbHeight }}
              >
                <Avatar size="md" uri={profile.avatarUri} name={profile.name} />
              </Pressable>
            </Animated.View>
          ) : null}
          <Animated.View
            {...faceProps(!isProfile)}
            className="absolute right-0 top-0"
            style={actionsStyle}
          >
            <View className={clsx("items-center", isVertical ? "flex-col-reverse" : "flex-row")} style={capsule}>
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
                className="bg-separator"
                style={
                  isVertical
                    ? { width: HEADER.dividerHeight, height: HEADER.dividerWidth }
                    : { width: HEADER.dividerWidth, height: HEADER.dividerHeight }
                }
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
            </View>
          </Animated.View>
        </Animated.View>
      </GlassOrb>
    </View>
  );
}
