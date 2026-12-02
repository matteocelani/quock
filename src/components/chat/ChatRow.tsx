// Single row in ChatHistoryPanel — swipe right to Pin, swipe left to Delete, long-press for the full menu.

import React, { useCallback, useRef } from "react";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { Text, View } from "react-native";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import { Pressable } from "@/components/ui/Pressable";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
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
  // Window-space top and height of the row, for placing the long-press menu under it.
  y: number;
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
        <Icon size={iconSize.xl} color={colors.actionForeground} strokeWidth={strokeWidth.regular} />
      </View>
    </Pressable>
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
}: ChatRowProps): React.ReactElement {
  const haptics = useHaptics();
  const colors = useThemeColors();
  const isAnswering = useIsStreaming(chat.id);
  const swipeableRef = useRef<SwipeableMethods>(null);
  const rowRef = useRef<View>(null);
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
    rowRef.current?.measureInWindow((_x, y, _width, height) => {
      onLongPress(chat, { y, height });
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
  const renderRightActions = useCallback(
    (): React.ReactElement => (
      <View style={{ paddingLeft: componentLayout.drawerState.actionGap, paddingRight: componentLayout.drawer.rowInset }}>
        <SwipeAction
          icon={Trash2}
          fill={colors.destructive}
          onPress={handleDeletePress}
          accessibilityLabel="Delete chat"
          testID="chat-row-delete"
        />
      </View>
    ),
    [colors.destructive, handleDeletePress],
  );
  // Fallback to the excerpt when the chat has no title yet (drafts).
  const rowLabel = chat.title.length > 0 ? chat.title : chat.excerpt;
  return (
    <View>
      <ReanimatedSwipeable
        ref={swipeableRef}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        overshootLeft={false}
        overshootRight={false}
        friction={motion.swipeFriction}
        leftThreshold={motion.swipeRightThreshold}
        rightThreshold={motion.swipeRightThreshold}
        // `willOpen` fires at animation start; surfaces the ref for the parent's single-open rule.
        onSwipeableWillOpen={(): void => {
          onSwipeOpen?.(swipeableRef.current);
        }}
      >
        <Pressable
          ref={rowRef}
          onPress={(): void => onTap(chat.id)}
          onLongPress={handleLongPress}
          accessibilityLabel={rowLabel}
          testID={`chat-row-${chat.id}`}
          className={isCurrent ? "bg-surface-raised-card" : undefined}
          style={{
            marginHorizontal: componentLayout.drawer.rowInset,
            borderRadius: componentLayout.drawer.rowRadius,
            minHeight: componentLayout.drawer.rowMinHeight,
            paddingHorizontal: componentLayout.drawer.rowPadX,
            justifyContent: "center",
          }}
        >
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <Text
              className={isCurrent ? "flex-1 font-sans font-semibold text-body text-label" : "flex-1 font-sans text-body text-label"}
              numberOfLines={1}
            >
              {rowLabel}
            </Text>
            {isAnswering ? <AnsweringDots /> : null}
          </View>
        </Pressable>
      </ReanimatedSwipeable>
    </View>
  );
}
