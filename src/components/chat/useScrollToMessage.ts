// Brings one message of the thread under the header: a search hit, or the answer a notification named.

import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { componentLayout } from "@/lib/design/tokens";
import type { DbMessage } from "@/lib/db/types";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { MessageId } from "@/lib/types/ids";
import { HIT_SETTLE_FRAMES, HIT_SETTLED_FRAMES } from "@/modules/chat/constants";

export interface ScrollToMessageOptions {
  listRef: RefObject<FlashListRef<DbMessage> | null>;
  messages: readonly DbMessage[];
  topInset: number;
  isAtBottomRef: RefObject<boolean>;
  isDraggingRef: RefObject<boolean>;
}

export function useScrollToMessage({ listRef, messages, topInset, isAtBottomRef, isDraggingRef }: ScrollToMessageOptions): (id: MessageId) => void {
  const frameRef = useRef<number>(0);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);
  return useCallback(
    (id: MessageId): void => {
      const index = messages.findIndex((m) => m.id === id);
      if (index < 0) return;
      isDraggingRef.current = false;
      // Unpinned without offering the jump: the frames show it only after the user has scrolled.
      isAtBottomRef.current = false;
      // The hit opens a fixed band under the header, so the question that led to it stays in view above it. By offset,
      // not by index: FlashList caps an index scroll short of the composer's room, which would leave the hit under it.
      const scroll = (): number | null => {
        const list = listRef.current;
        const layout = list?.getLayout(index);
        if (list === null || list === undefined || layout === undefined) return null;
        const offset = Math.max(0, list.getFirstItemOffset() + layout.y - topInset - componentLayout.searchHit.contextAbove);
        list.scrollToOffset({ offset, animated: false });
        return offset;
      };
      let last = scroll();
      if (!IS_MAC_BUILD) return;
      // Rows not drawn yet only have a guessed height, which puts a hit far up a long thread several answers off: aimed
      // again as the rows around it are measured.
      cancelAnimationFrame(frameRef.current);
      let framesLeft = HIT_SETTLE_FRAMES;
      let still = 0;
      const settle = (): void => {
        if (isDraggingRef.current || isAtBottomRef.current) return;
        const offset = scroll();
        still = offset === last ? still + 1 : 0;
        last = offset;
        framesLeft -= 1;
        if (framesLeft > 0 && still < HIT_SETTLED_FRAMES) frameRef.current = requestAnimationFrame(settle);
      };
      frameRef.current = requestAnimationFrame(settle);
    },
    [isAtBottomRef, isDraggingRef, listRef, messages, topInset],
  );
}
