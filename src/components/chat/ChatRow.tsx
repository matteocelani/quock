// Single row in ChatHistoryPanel — swipe right to Pin, swipe left to Delete (a full swipe deletes at once), long-press for the menu.

import React, { useCallback, useRef, useState } from "react";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import { runOnJS, useAnimatedReaction, type SharedValue } from "react-native-reanimated";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { Text, View, useWindowDimensions } from "react-native";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import { Pressable } from "@/components/ui/Pressable";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  boxShadow,
  componentLayout,
  iconSize,
  motion,
  strokeWidth,
  timingsNamed,
} from "@/lib/design/tokens";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";

export interface ChatRowFrame {
  // Window-space box of the row, for lifting it over the blurred page.
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ChatRowProps {
  chat: ChatSummary;
  isCurrent: boolean;
  onTap: (id: ChatId) => void;
  onDelete: (id: ChatId) => void;
  onPin: (id: ChatId, isPinned: boolean) => void;
  onLongPress: (chat: ChatSummary, frame: ChatRowFrame) => void;
  /** Called whenever this row's swipe opens. The parent uses it to enforce a "single open at a time" rule by closing any previously opened row. */
  onSwipeOpen?: (swipeable: SwipeableMethods | null) => void;
  // Starts with this action rail already open, to show a swipe state at rest (previews).
  initialSwipe?: "pin" | "delete";
}

interface SwipeActionProps {
  icon: LucideIcon;
  fill: string;
  onPress: () => void;
  accessibilityLabel: string;
  testID: string;
}
// Opaque rounded block the row's height, like Mail's: icon only, the label lives in the accessibility name.
function SwipeAction({ icon: Icon, fill, onPress, accessibilityLabel, testID }: SwipeActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} testID={testID}>
      <View
        className="items-center justify-center"
        style={{
          width: componentLayout.drawerState.actionWidth,
          height: componentLayout.drawer.rowMinHeight,
          borderRadius: componentLayout.drawer.rowRadius,
          backgroundColor: fill,
        }}
      >
        <Icon size={iconSize.xl} color={colors.actionForeground} strokeWidth={strokeWidth.bold} />
      </View>
    </Pressable>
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
function DeleteRail({ translation, armDistance, onArmedChange, onPress }: DeleteRailProps): React.ReactElement {
  const colors = useThemeColors();
  useAnimatedReaction(
    () => -translation.value > armDistance,
    (isArmed, wasArmed) => {
      if (isArmed !== wasArmed) runOnJS(onArmedChange)(isArmed);
    },
    [armDistance],
  );
  return (
    <View style={{ paddingLeft: componentLayout.drawerState.actionGap, paddingRight: componentLayout.drawer.rowInset }}>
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

export function ChatRow({
  chat,
  isCurrent,
  onTap,
  onDelete,
  onPin,
  onLongPress,
  onSwipeOpen,
  initialSwipe,
}: ChatRowProps): React.ReactElement {
  const haptics = useHaptics();
  const colors = useThemeColors();
  const { width: windowWidth } = useWindowDimensions();
  const isAnswering = useIsStreaming(chat.id);
  const swipeableRef = useRef<SwipeableMethods>(null);
  const rowRef = useRef<View>(null);
  // Mirrors the drag distance, read at release: a ref because the willOpen callback must see the latest value synchronously.
  const isArmedRef = useRef<boolean>(false);
  const [isSwiping, setIsSwiping] = useState<boolean>(false);
  // Holds the deferred-action timer so we can cancel it if the row unmounts before it fires.
  const pendingActionRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Defer the action until the swipeable close animation finishes — otherwise its gesture handler stays armed and the row refuses to reopen on the next swipe.
  // A light tap on pin: unlike delete there is no toast after it, so the hand needs the confirmation.
  const handlePinPress = useCallback((): void => {
    haptics.light();
    swipeableRef.current?.close();
    pendingActionRef.current = setTimeout(() => {
      onPin(chat.id, !chat.isPinned);
    }, timingsNamed.swipeCloseTail);
  }, [chat.id, chat.isPinned, haptics, onPin]);
  const handleDeletePress = useCallback((): void => {
    swipeableRef.current?.close();
    pendingActionRef.current = setTimeout(() => {
      onDelete(chat.id);
    }, timingsNamed.swipeCloseTail);
  }, [chat.id, onDelete]);
  const handleArmedChange = useCallback(
    (isArmed: boolean): void => {
      isArmedRef.current = isArmed;
      if (isArmed) haptics.medium();
    },
    [haptics],
  );
  React.useEffect(() => {
    if (initialSwipe === "pin") swipeableRef.current?.openLeft();
    if (initialSwipe === "delete") swipeableRef.current?.openRight();
  }, [initialSwipe]);
  React.useEffect(
    () => () => {
      if (pendingActionRef.current !== null) {
        clearTimeout(pendingActionRef.current);
      }
    },
    [],
  );
  const handleLongPress = useCallback((): void => {
    haptics.medium();
    rowRef.current?.measureInWindow((x, y, width, height) => {
      onLongPress(chat, { x, y, width, height });
    });
  }, [chat, haptics, onLongPress]);
  const renderLeftActions = useCallback(
    (): React.ReactElement => (
      <View style={{ paddingLeft: componentLayout.drawer.rowInset, paddingRight: componentLayout.drawerState.actionGap }}>
        <SwipeAction
          icon={chat.isPinned ? PinOff : Pin}
          fill={colors.actionPin}
          onPress={handlePinPress}
          accessibilityLabel={chat.isPinned ? "Unpin chat" : "Pin chat"}
          testID="chat-row-pin"
        />
      </View>
    ),
    [chat.isPinned, colors.actionPin, handlePinPress],
  );
  const armDistance = (windowWidth * componentLayout.drawer.widthRatio) * componentLayout.drawer.fullSwipeRatio;
  const renderRightActions = useCallback(
    (_progress: SharedValue<number>, translation: SharedValue<number>): React.ReactElement => (
      <DeleteRail
        translation={translation}
        armDistance={armDistance}
        onArmedChange={handleArmedChange}
        onPress={handleDeletePress}
      />
    ),
    [armDistance, handleArmedChange, handleDeletePress],
  );
  // Fallback to the excerpt when the chat has no title yet (drafts).
  const rowLabel = chat.title.length > 0 ? chat.title : chat.excerpt;
  const isEmphasized = isCurrent || chat.isUnread;
  const isFilled = isCurrent || isSwiping;
  return (
    <View>
      <ReanimatedSwipeable
        ref={swipeableRef}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        overshootLeft={false}
        overshootRight
        // 1: past the Delete block the row follows the finger, so a full swipe is a real distance to cover.
        overshootFriction={1}
        friction={motion.swipeFriction}
        leftThreshold={motion.swipeRightThreshold}
        rightThreshold={motion.swipeRightThreshold}
        onSwipeableOpenStartDrag={(): void => setIsSwiping(true)}
        onSwipeableCloseStartDrag={(): void => setIsSwiping(true)}
        onSwipeableClose={(): void => setIsSwiping(false)}
        // `willOpen` fires at animation start; surfaces the ref for the parent's single-open rule and takes a full swipe to its delete.
        onSwipeableWillOpen={(direction): void => {
          onSwipeOpen?.(swipeableRef.current);
          if (direction === "right" && isArmedRef.current) {
            isArmedRef.current = false;
            onDelete(chat.id);
          }
        }}
      >
        <View
          style={{
            marginHorizontal: componentLayout.drawer.rowInset,
            borderRadius: componentLayout.drawer.rowRadius,
            backgroundColor: isFilled ? colors.surfaceRaisedCard : "transparent",
            ...(isCurrent ? { boxShadow: boxShadow.drawerRowOn } : null),
          }}
        >
          <Pressable
            ref={rowRef}
            onPress={(): void => onTap(chat.id)}
            onLongPress={handleLongPress}
            accessibilityLabel={`${rowLabel}${chat.isUnread ? ", unread" : ""}`}
            testID={`chat-row-${chat.id}`}
          >
            {/* Padding and gap live on this inner row: Pressable wraps its children, so they would not reach them. */}
            <View
              className="flex-row items-center"
              style={{
                minHeight: componentLayout.drawer.rowMinHeight,
                paddingHorizontal: componentLayout.drawer.rowPadX,
                gap: 10,
              }}
            >
              <Text
                className={isEmphasized ? "flex-1 font-sans font-semibold text-body text-foreground" : "flex-1 font-sans text-body text-foreground"}
                numberOfLines={1}
              >
                {rowLabel}
              </Text>
              {isAnswering ? (
                <AnsweringDots />
              ) : chat.isUnread ? (
                <View
                  testID="chat-row-unread"
                  style={{
                    width: componentLayout.drawer.unreadDot,
                    height: componentLayout.drawer.unreadDot,
                    borderRadius: componentLayout.drawer.unreadDot / 2,
                    backgroundColor: colors.primary,
                  }}
                />
              ) : null}
            </View>
          </Pressable>
        </View>
      </ReanimatedSwipeable>
    </View>
  );
}
