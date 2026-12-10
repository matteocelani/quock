// Pin and Delete rails behind a chat row; their measurements stay independent of the row's own geometry.

import React from "react";
import { type LucideIcon } from "lucide-react-native";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Trash2 from "lucide-react-native/icons/trash-2";
import { View } from "react-native";
import {
  runOnJS,
  useAnimatedReaction,
  type SharedValue,
} from "react-native-reanimated";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

interface SwipeActionProps {
  icon: LucideIcon;
  fill: string;
  onPress: () => void;
  accessibilityLabel: string;
  testID: string;
}
// Opaque rounded block the row's height, like Mail's: icon only, the label lives in the accessibility name. It stretches
// with the row, so a title grown by Dynamic Type still reads as one card beside its action.
function SwipeAction({
  icon,
  fill,
  onPress,
  accessibilityLabel,
  testID,
}: SwipeActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      className="flex-1"
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View
        className="flex-1 items-center justify-center"
        style={{
          width: componentLayout.drawer.swipeActionWidth,
          minHeight: componentLayout.drawer.rowMinHeight,
          borderRadius: componentLayout.drawer.rowRadius,
          backgroundColor: fill,
        }}
      >
        <Icon icon={icon} size="xl" color={colors.actionForeground} />
      </View>
    </Pressable>
  );
}

// The row slides by the block plus its gap: the row's own 8pt inset already clears the drawer edge, so the block
// overhangs the rail by that inset minus the gap and lands 6pt from the row, 8pt from the edge, as drawn.
const RAIL_WIDTH =
  componentLayout.drawer.swipeActionWidth +
  componentLayout.drawer.swipeActionGap;

interface PinRailProps {
  translation: SharedValue<number>;
  // Mirrors the leading drag, so the row can keep its trailing edge in place while it slides.
  leadingShift: SharedValue<number>;
  isPinned: boolean;
  onPress: () => void;
}
// The Pin block on the leading edge.
// design: 40-chats.html#Chats · swipe to pin
export function PinRail({
  translation,
  leadingShift,
  isPinned,
  onPress,
}: PinRailProps): React.ReactElement {
  const colors = useThemeColors();
  useAnimatedReaction(
    () => Math.max(0, translation.value),
    (shift) => {
      leadingShift.value = shift;
    },
  );
  return (
    <View
      style={{
        width: RAIL_WIDTH,
        paddingLeft: componentLayout.drawer.rowInset,
      }}
    >
      <SwipeAction
        icon={isPinned ? PinOff : Pin}
        fill={colors.actionPin}
        onPress={onPress}
        accessibilityLabel={isPinned ? "Unpin chat" : "Pin chat"}
        testID="chat-row-pin"
      />
    </View>
  );
}

interface DeleteRailProps {
  translation: SharedValue<number>;
  // Drag distance past which letting go deletes at once.
  armDistance: number;
  onArmedChange: (isArmed: boolean) => void;
  onPress: () => void;
}
// The Delete block, which also reports when the drag has gone far enough to delete on release.
// design: 40-chats.html#Chats · swipe to delete
export function DeleteRail({
  translation,
  armDistance,
  onArmedChange,
  onPress,
}: DeleteRailProps): React.ReactElement {
  const colors = useThemeColors();
  useAnimatedReaction(
    () => -translation.value > armDistance,
    (isArmed, wasArmed) => {
      if (isArmed !== wasArmed) runOnJS(onArmedChange)(isArmed);
    },
    [armDistance],
  );
  return (
    <View
      className="items-end"
      style={{
        width: RAIL_WIDTH,
        paddingRight: componentLayout.drawer.rowInset,
      }}
    >
      <SwipeAction
        icon={Trash2}
        fill={colors.destructive}
        onPress={onPress}
        accessibilityLabel="Delete chat"
        testID="chat-row-delete"
      />
    </View>
  );
}
