// Single row in ChatHistoryPanel — swipe right to Pin, swipe left to Delete (a full swipe deletes at once), long-press for the menu.

import React, { useCallback, useRef, useState } from "react";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { View, type LayoutChangeEvent } from "react-native";
import { shallow } from "zustand/shallow";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import { DeleteRail, PinRail } from "@/components/chat/ChatRowRails";
import { RowFrame } from "@/components/patterns/RowFrame";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { surfaceLayoutTransition } from "@/lib/design/motion";
import {
  boxShadow,
  componentLayout,
  motion,
  timingsNamed,
} from "@/lib/design/tokens";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";

export interface ChatRowFrame {
  // Box of the row relative to the Chats panel's root (Android's viewport offset cancelled), for lifting it over the blurred page.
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

// A reread list keeps the old objects only by position, so a row that moved holds on what its chat says, not on the object.
function isSameChatRow({ chat, ...prev }: ChatRowProps, { chat: nextChat, ...next }: ChatRowProps): boolean {
  return shallow(chat, nextChat) && shallow(prev, next);
}

// Memoized: a list that changes re-renders the rows that changed, not all of them.
export const ChatRow = React.memo(function ChatRow({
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
  const isAnswering = useIsStreaming(chat.id);
  const swipeableRef = useRef<SwipeableMethods>(null);
  const rowRef = useRef<View>(null);
  // Mirrors the drag distance, read at release: a ref because the willOpen callback must see the latest value synchronously.
  const isArmedRef = useRef<boolean>(false);
  const [isSwiping, setIsSwiping] = useState<boolean>(false);
  // Holds the deferred-action timer so we can cancel it if the row unmounts before it fires.
  const pendingActionRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Defer the action until the swipeable close animation finishes — otherwise its gesture handler stays armed and the row refuses to reopen on the next swipe.
  const handlePinPress = useCallback((): void => {
    swipeableRef.current?.close();
    pendingActionRef.current = setTimeout(() => {
      onPin(chat.id, !chat.isPinned);
    }, timingsNamed.swipeCloseTail);
  }, [chat.id, chat.isPinned, onPin]);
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
  // The panel's real width (three quarters of a phone, or the iPad sidebar) sets how far a full swipe has to go.
  const [panelWidth, setPanelWidth] = useState<number>(0);
  // The rails are measured on open, so a preset swipe waits for the first layout instead of opening at width 0.
  const hasPresetSwipeRef = useRef<boolean>(false);
  const handleLayout = useCallback((e: LayoutChangeEvent): void => {
    setPanelWidth(e.nativeEvent.layout.width);
    if (initialSwipe === undefined || hasPresetSwipeRef.current) return;
    hasPresetSwipeRef.current = true;
    requestAnimationFrame(() => {
      setIsSwiping(true);
      if (initialSwipe === "pin") swipeableRef.current?.openLeft();
      else swipeableRef.current?.openRight();
    });
  }, [initialSwipe]);
  React.useEffect(
    () => () => {
      if (pendingActionRef.current !== null) {
        clearTimeout(pendingActionRef.current);
      }
    },
    [],
  );
  // The row's Pressable plays the menu's Medium.
  const handleLongPress = useCallback((): void => {
    rowRef.current?.measureInWindow((x, y, width, height) => {
      onLongPress(chat, { x, y, width, height });
    });
  }, [chat, onLongPress]);
  // A leading swipe narrows the row rather than pushing it off the drawer: its trailing edge stays where it was.
  const leadingShift = useSharedValue<number>(0);
  const rowStyle = useAnimatedStyle(() => ({
    marginRight: componentLayout.drawer.rowInset + leadingShift.value,
  }));
  const renderLeftActions = useCallback(
    (_progress: SharedValue<number>, translation: SharedValue<number>): React.ReactElement => (
      <PinRail translation={translation} leadingShift={leadingShift} isPinned={chat.isPinned} onPress={handlePinPress} />
    ),
    [chat.isPinned, handlePinPress, leadingShift],
  );
  const armDistance = panelWidth > 0 ? panelWidth * componentLayout.drawer.fullSwipeRatio : Number.POSITIVE_INFINITY;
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
    // The glide to a new place lives here, inside the memo, so a list that grows does not touch the rows it already has.
    <Animated.View layout={surfaceLayoutTransition} onLayout={handleLayout}>
      <RowFrame
        preset="chat"
        ref={rowRef}
        body={
          <HStack gap={componentLayout.drawer.rowGap}>
            <Text weight={isEmphasized ? "semibold" : undefined} className="flex-1" numberOfLines={1}>
              {rowLabel}
            </Text>
            {isAnswering ? (
              <AnsweringDots />
            ) : chat.isUnread ? (
              <View
                testID="chat-row-unread"
                className="rounded-full"
                style={{
                  width: componentLayout.drawer.unreadDot,
                  height: componentLayout.drawer.unreadDot,
                  backgroundColor: colors.primary,
                }}
              />
            ) : null}
          </HStack>
        }
        onPress={(): void => onTap(chat.id)}
        onLongPress={handleLongPress}
        accessibilityLabel={`${rowLabel}${isAnswering ? ", answering" : chat.isUnread ? ", unread" : ""}`}
        accessibilityState={{ selected: isCurrent }}
        testID={`chat-row-${chat.id}`}
        swipe={(row): React.ReactElement => (
          <ReanimatedSwipeable
            ref={swipeableRef}
            renderLeftActions={renderLeftActions}
            renderRightActions={renderRightActions}
            overshootLeft={false}
            // At the default overshoot friction the row follows the finger past the Delete block, so a full swipe is a real distance to cover.
            overshootRight
            friction={motion.swipeFriction}
            leftThreshold={motion.swipeRightThreshold}
            rightThreshold={motion.swipeRightThreshold}
            onSwipeableOpenStartDrag={(): void => setIsSwiping(true)}
            onSwipeableCloseStartDrag={(): void => setIsSwiping(true)}
            onSwipeableClose={(): void => setIsSwiping(false)}
            // `willOpen` fires at animation start; surfaces the ref for the parent's single-open rule and takes a full swipe to its delete.
            onSwipeableWillOpen={(direction): void => {
              // An open rail keeps the row filled, so the slid row reads as one card beside its action.
              setIsSwiping(true);
              onSwipeOpen?.(swipeableRef.current);
              if (direction === "right" && isArmedRef.current) {
                isArmedRef.current = false;
                onDelete(chat.id);
              }
            }}
          >
            <Animated.View
              style={[
                {
                  marginLeft: componentLayout.drawer.rowInset,
                  borderRadius: componentLayout.drawer.rowRadius,
                  backgroundColor: isFilled ? colors.surfaceRaisedCard : "transparent",
                  ...(isCurrent ? { boxShadow: boxShadow.drawerRowOn } : null),
                },
                rowStyle,
              ]}
            >
              {row}
            </Animated.View>
          </ReanimatedSwipeable>
        )}
      />
    </Animated.View>
  );
}, isSameChatRow);
