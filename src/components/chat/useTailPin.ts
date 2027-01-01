// Keeps a reader who is at the end of the thread there when the room below it or the last reply changes height.

import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import type { DbMessage } from "@/lib/db/types";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { LANDING_SETTLE_MS } from "@/modules/chat/constants";

export interface TailPinOptions {
  listRef: RefObject<Pick<FlashListRef<DbMessage>, "scrollToEnd"> | null>;
  isAtBottomRef: RefObject<boolean>;
  isDraggingRef: RefObject<boolean>;
  // When the reader last touched the thread; whoever makes the thread follow its end again sets it back to 0.
  touchedAtRef: RefObject<number>;
  // The thread is still unseen, held at its end by its opening.
  isOpeningRef: RefObject<boolean>;
  isStreaming: boolean;
  bottomInset: number;
}

export interface TailPin {
  // The thread's height changed: a streaming reply took a new line, or one that just landed is redrawn or gets its sources.
  followHeight: () => void;
  // A tap can open a thinking block, which grows the thread too: from the first touch the page is the reader's.
  releaseLanding: () => void;
  // The list itself took another size, as it does all along the drag of a Mac window's edge.
  followViewport: () => void;
}

// Call it below the list's own effects: an opened search hit must let go of the end before the frame queued here at mount.
export function useTailPin({ listRef, isAtBottomRef, isDraggingRef, touchedAtRef, isOpeningRef, isStreaming, bottomInset }: TailPinOptions): TailPin {
  // Keyboard open/close changes bottomInset; if the user was pinned to the tail, follow the inset so the last bubble keeps clearing the composer instead of being trapped behind the keyboard.
  useEffect(() => {
    if (!isAtBottomRef.current || isOpeningRef.current) return;
    requestAnimationFrame(() => {
      if (!isDraggingRef.current && isAtBottomRef.current) {
        listRef.current?.scrollToEnd({ animated: true });
      }
    });
  }, [bottomInset, isAtBottomRef, isDraggingRef, isOpeningRef, listRef]);
  // An opened thread settles as a landed reply does: what is measured late must not leave the reader above the end.
  const landedAtRef = useRef<number | null>(isOpeningRef.current ? Date.now() : null);
  const wasStreamingRef = useRef<boolean>(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) landedAtRef.current = Date.now();
    if (isStreaming) landedAtRef.current = null;
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);
  const followHeight = useCallback((): void => {
    if (isOpeningRef.current) return;
    // The text is painted at its own pace, behind the tokens: following the tokens alone left its last line under the composer.
    const landedAt = landedAtRef.current;
    const isSettling = landedAt !== null && Date.now() - landedAt < LANDING_SETTLE_MS;
    if (!isStreaming && !isSettling) return;
    // A tap that opens a block while the reply is silent grows the thread as well, and must not throw it to the end.
    if (Date.now() - touchedAtRef.current < LANDING_SETTLE_MS) return;
    if (isAtBottomRef.current && !isDraggingRef.current) listRef.current?.scrollToEnd({ animated: false });
  }, [isAtBottomRef, isDraggingRef, isOpeningRef, isStreaming, listRef, touchedAtRef]);
  const releaseLanding = useCallback((): void => {
    touchedAtRef.current = Date.now();
  }, [touchedAtRef]);
  const isLaidOutRef = useRef<boolean>(false);
  const followViewport = useCallback((): void => {
    const isResize = isLaidOutRef.current;
    isLaidOutRef.current = true;
    // The first size is the opening's: FlashList walks to the end in steps, and would take a search hit with it.
    if (!IS_MAC_BUILD || !isResize || isOpeningRef.current || !isAtBottomRef.current) return;
    // Lines wrap again a moment after the list is resized, so the thread settles as a landed reply does.
    landedAtRef.current = Date.now();
    touchedAtRef.current = 0;
    listRef.current?.scrollToEnd({ animated: false });
  }, [isAtBottomRef, isOpeningRef, listRef, touchedAtRef]);
  return { followHeight, releaseLanding, followViewport };
}
