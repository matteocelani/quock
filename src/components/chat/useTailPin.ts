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
  // The thread's height changed: right after a landing its text is redrawn and its sources come in.
  pinLanding: () => void;
  // The reader touched the thread: what grows from here on is their doing.
  releaseLanding: () => void;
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
  const wasStreamingRef = useRef<boolean>(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) landedAtRef.current = Date.now();
    if (isStreaming) landedAtRef.current = null;
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);
  const pinLanding = useCallback((): void => {
    const landedAt = landedAtRef.current;
    if (landedAt === null || Date.now() - landedAt >= LANDING_SETTLE_MS) return;
    if (isAtBottomRef.current && !isDraggingRef.current) listRef.current?.scrollToEnd({ animated: false });
  }, [isAtBottomRef, isDraggingRef, listRef]);
  const releaseLanding = useCallback((): void => {
    landedAtRef.current = null;
  }, []);
  return { pinLanding, releaseLanding };
}
