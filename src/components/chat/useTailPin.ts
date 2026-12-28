// Keeps a reader who is at the end of the thread there when the room below it or the last reply changes height.

import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import type { DbMessage } from "@/lib/db/types";
import { LANDING_SETTLE_MS } from "@/modules/chat/constants";

export interface TailPinOptions {
  listRef: RefObject<Pick<FlashListRef<DbMessage>, "scrollToEnd"> | null>;
  isAtBottomRef: RefObject<boolean>;
  isDraggingRef: RefObject<boolean>;
  isStreaming: boolean;
  bottomInset: number;
}

export interface TailPin {
  // The thread's height changed: a streaming reply took a new line, or one that just landed is redrawn or gets its sources.
  followHeight: () => void;
  // The reader touched the thread: what grows right after is their doing.
  releaseLanding: () => void;
  // The thread follows its end again: an earlier touch no longer holds the page.
  resumeFollow: () => void;
}

export function useTailPin({ listRef, isAtBottomRef, isDraggingRef, isStreaming, bottomInset }: TailPinOptions): TailPin {
  // Keyboard open/close changes bottomInset; if the user was pinned to the tail, follow the inset so the last bubble keeps clearing the composer instead of being trapped behind the keyboard.
  useEffect(() => {
    if (!isAtBottomRef.current) return;
    requestAnimationFrame(() => {
      if (!isDraggingRef.current && isAtBottomRef.current) {
        listRef.current?.scrollToEnd({ animated: true });
      }
    });
  }, [bottomInset, isAtBottomRef, isDraggingRef, listRef]);
  const landedAtRef = useRef<number | null>(null);
  const touchedAtRef = useRef<number>(0);
  const wasStreamingRef = useRef<boolean>(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) landedAtRef.current = Date.now();
    if (isStreaming) landedAtRef.current = null;
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);
  const followHeight = useCallback((): void => {
    // The text is painted at its own pace, behind the tokens: following the tokens alone left its last line under the composer.
    const landedAt = landedAtRef.current;
    const isSettling = landedAt !== null && Date.now() - landedAt < LANDING_SETTLE_MS;
    if (!isStreaming && !isSettling) return;
    // A tap that opens a block while the reply is silent grows the thread as well, and must not throw it to the end.
    if (Date.now() - touchedAtRef.current < LANDING_SETTLE_MS) return;
    if (isAtBottomRef.current && !isDraggingRef.current) listRef.current?.scrollToEnd({ animated: false });
  }, [isAtBottomRef, isDraggingRef, isStreaming, listRef]);
  const releaseLanding = useCallback((): void => {
    touchedAtRef.current = Date.now();
  }, []);
  const resumeFollow = useCallback((): void => {
    touchedAtRef.current = 0;
  }, []);
  return { followHeight, releaseLanding, resumeFollow };
}
