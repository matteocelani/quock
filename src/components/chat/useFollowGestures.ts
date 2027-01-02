// What the reader's own gestures do to following a reply: a drag or a tap on the status bar lets go, a return to the end takes hold again.

import type { FlashListRef } from "@shopify/flash-list";
import { useCallback, useRef, type RefObject } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import type { DbMessage } from "@/lib/db/types";
import { dismissKeyboardOnFlick } from "@/components/chat/keyboardDismissal";
import {
  AT_BOTTOM_CLAMP_PX,
  AT_BOTTOM_REENGAGE_PX,
  DRAG_NET_DEAD_ZONE_PX,
} from "@/modules/chat/constants";

type OnScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => void;

interface UseFollowGesturesArgs {
  listRef: RefObject<FlashListRef<DbMessage> | null>;
  isDraggingRef: RefObject<boolean>;
  setFollow: (isFollowing: boolean) => void;
}

interface FollowGestures {
  onBeginDrag: OnScroll;
  onEndDrag: OnScroll;
  onMomentumEnd: OnScroll;
  onScrollToTop: OnScroll;
}

export function useFollowGestures({
  listRef,
  isDraggingRef,
  setFollow,
}: UseFollowGesturesArgs): FollowGestures {
  // Follow gating runs on the drag lifecycle only: a real finger drag releases follow instantly (programmatic scrolls never fire begin-drag, so no false positives), and re-engage is decided once per gesture at its end. A streaming reply is one giant growing row, so per-event offset deltas and mid-growth contentSize are both too unreliable to gate on.
  const dragStartYRef = useRef<number>(0);
  // Armed at end-drag so momentum-end only acts when it concludes a real user gesture; iOS emits a synthetic momentum-end for every non-animated programmatic scrollToEnd.
  const isUserGestureRef = useRef<boolean>(false);
  const onBeginDrag = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      isDraggingRef.current = true;
      dragStartYRef.current = contentOffset.y;
      // A list shorter than the viewport can't scroll; releasing would only flash the jump button.
      if (contentSize.height <= layoutMeasurement.height) return;
      setFollow(false);
    },
    [isDraggingRef, setFollow],
  );
  // A tap on the status bar leaves the end without a drag.
  const onScrollToTop = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
      const { contentSize, layoutMeasurement } = e.nativeEvent;
      if (contentSize.height <= layoutMeasurement.height) return;
      setFollow(false);
      // A reply being written cancels the system's climb with its next step down.
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [listRef, setFollow],
  );
  // Gesture direction comes from NET displacement (end minus start), never per-event deltas: a slow drag moves ~1px per event and is direction-blind to any epsilon. At the clamped bottom the offset can't lie regardless of contentSize lag, so engagement there is unconditional; otherwise re-engage only when the user arrived moving down and near the end.
  const maybeReengage = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      const net = contentOffset.y - dragStartYRef.current;
      if (
        distanceFromBottom <= AT_BOTTOM_CLAMP_PX ||
        (net > DRAG_NET_DEAD_ZONE_PX &&
          distanceFromBottom <= AT_BOTTOM_REENGAGE_PX)
      ) {
        setFollow(true);
      }
    },
    [setFollow],
  );
  const onEndDrag = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
      isDraggingRef.current = false;
      isUserGestureRef.current = true;
      maybeReengage(e);
      dismissKeyboardOnFlick(e);
    },
    [isDraggingRef, maybeReengage],
  );
  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
      // A momentum-end with the finger down is a cancelled prior scroll (fling catch), and an unarmed one is synthetic or programmatic; neither concludes the user's gesture.
      if (isDraggingRef.current || !isUserGestureRef.current) return;
      isUserGestureRef.current = false;
      maybeReengage(e);
    },
    [isDraggingRef, maybeReengage],
  );
  return { onBeginDrag, onEndDrag, onMomentumEnd, onScrollToTop };
}
