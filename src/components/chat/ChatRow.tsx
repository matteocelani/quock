// Single row in ChatHistoryPanel — swipe right to Pin, swipe left to Delete (a full swipe deletes at once), long-press for the menu.

import React, { useCallback, useRef, useState } from "react";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { Text, View, type AccessibilityState, type LayoutChangeEvent } from "react-native";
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

export interface ChatRowBodyProps {
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  accessibilityState?: AccessibilityState;
  // Air above and below, for a search hit that runs to two lines.
  padY?: number;
  testID: string;
  children: React.ReactNode;
}
// The tappable body of a drawer row (.q-drawer-row): 44pt at least, 14pt sides. Padding lives on the inner View, as
// Pressable wraps its children and would not reach them; the caller lays the content out inside.
export const ChatRowBody = React.forwardRef<View, ChatRowBodyProps>(function ChatRowBody(
  { onPress, onLongPress, accessibilityLabel, accessibilityState, padY = 0, testID, children },
  ref,
) {
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      {...(onLongPress !== undefined ? { onLongPress } : {})}
      accessibilityLabel={accessibilityLabel}
      {...(accessibilityState !== undefined ? { accessibilityState } : {})}
      testID={testID}
    >
      <View
        className="justify-center"
        style={{
          minHeight: componentLayout.drawer.rowMinHeight,
          paddingHorizontal: componentLayout.drawer.rowPadX,
          paddingVertical: padY,
        }}
      >
        {children}
      </View>
    </Pressable>
  );
});

interface SwipeActionProps {
  icon: LucideIcon;
  fill: string;
  onPress: () => void;
  accessibilityLabel: string;
  testID: string;
}
// Opaque rounded block the row's height, like Mail's: icon only, the label lives in the accessibility name. It stretches
// with the row, so a title grown by Dynamic Type still reads as one card beside its action.
function SwipeAction({ icon: Icon, fill, onPress, accessibilityLabel, testID }: SwipeActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable className="flex-1" onPress={onPress} accessibilityLabel={accessibilityLabel} testID={testID}>
      <View
        className="flex-1 items-center justify-center"
        style={{
          width: componentLayout.drawerState.actionWidth,
          minHeight: componentLayout.drawer.rowMinHeight,
          borderRadius: componentLayout.drawer.rowRadius,
          backgroundColor: fill,
        }}
      >
        <Icon size={iconSize.xl} color={colors.actionForeground} strokeWidth={strokeWidth.bold} />
      </View>
    </Pressable>
  );
}

// The row slides by the block plus its gap: the row's own 8pt inset already clears the drawer edge, so the block
// overhangs the rail by that inset minus the gap and lands 6pt from the row, 8pt from the edge, as drawn.
const RAIL_WIDTH = componentLayout.drawerState.actionWidth + componentLayout.drawerState.actionGap;

interface PinRailProps {
  translation: SharedValue<number>;
  // Mirrors the leading drag, so the row can keep its trailing edge in place while it slides.
  leadingShift: SharedValue<number>;
  isPinned: boolean;
  onPress: () => void;
}
// The Pin block on the leading edge.
// design: 40-chats.html#Chats · swipe to pin
function PinRail({ translation, leadingShift, isPinned, onPress }: PinRailProps): React.ReactElement {
  const colors = useThemeColors();
  useAnimatedReaction(
    () => Math.max(0, translation.value),
    (shift) => {
      leadingShift.value = shift;
    },
  );
  return (
    <View style={{ width: RAIL_WIDTH, paddingLeft: componentLayout.drawer.rowInset }}>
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
    <View className="items-end" style={{ width: RAIL_WIDTH, paddingRight: componentLayout.drawer.rowInset }}>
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
  const handleLongPress = useCallback((): void => {
    haptics.medium();
    rowRef.current?.measureInWindow((x, y, width, height) => {
      onLongPress(chat, { x, y, width, height });
    });
  }, [chat, haptics, onLongPress]);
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
    <View onLayout={handleLayout}>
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
          <ChatRowBody
            ref={rowRef}
            onPress={(): void => onTap(chat.id)}
            onLongPress={handleLongPress}
            accessibilityLabel={`${rowLabel}${isAnswering ? ", answering" : chat.isUnread ? ", unread" : ""}`}
            accessibilityState={{ selected: isCurrent }}
            testID={`chat-row-${chat.id}`}
          >
            <View className="flex-row items-center" style={{ gap: componentLayout.drawer.rowGap }}>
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
          </ChatRowBody>
        </Animated.View>
      </ReanimatedSwipeable>
    </View>
  );
}
