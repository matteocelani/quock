// Opens a thread at its end. The last turns are drawn and measured unseen, then shown once their heights stop changing.

import type { FlashListRef } from "@shopify/flash-list";
import { createContext, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { DbMessage } from "@/lib/db/types";
import { OPENING_MAX_MS, OPENING_QUIET_MS } from "@/modules/chat/constants";

// Called by text that does not know its height yet; what it returns is called once it does.
type HoldOpening = () => () => void;
export const HoldOpeningContext = createContext<HoldOpening | null>(null);

export interface ThreadOpeningOptions {
  listRef: RefObject<Pick<FlashListRef<DbMessage>, "getNativeScrollRef" | "scrollToIndex"> | null>;
  viewportRef: RefObject<number>;
  // The rest is read at mount only. A reply still being written shows from its first word, and scrolls by itself.
  lastStatus: DbMessage["status"] | undefined;
  isStreaming: boolean;
  // The thread opens somewhere else: on a search hit, or at its start.
  hasOwnPlace: boolean;
}

export interface ThreadOpening {
  isOpening: boolean;
  isPlacing: boolean;
  isOpeningRef: RefObject<boolean>;
  hold: HoldOpening;
  follow: (contentHeight: number) => void;
}

export function useThreadOpening({
  listRef,
  viewportRef,
  lastStatus,
  isStreaming,
  hasOwnPlace,
}: ThreadOpeningOptions): ThreadOpening {
  const isBeingWritten = isStreaming || lastStatus === "pending" || lastStatus === "streaming";
  const [isOpening, setIsOpening] = useState<boolean>(!isBeingWritten && !hasOwnPlace);
  // The list still aims at its last turn.
  const [isPlacing, setIsPlacing] = useState<boolean>(isOpening);
  const isOpeningRef = useRef<boolean>(isOpening);
  const heightRef = useRef<number>(0);
  const holdsRef = useRef<number>(0);
  const quietRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // On the native view: FlashList's own scrollToEnd first walks to the last row, in steps and with pauses.
  const pinToEnd = useCallback((): void => {
    listRef.current?.getNativeScrollRef()?.scrollToEnd({ animated: false });
  }, [listRef]);
  const show = useCallback((): void => {
    if (!isOpeningRef.current) return;
    // FlashList returns to its initial index on every commit for a while, so that index goes a frame before the last pin.
    setIsPlacing(false);
    requestAnimationFrame(() => {
      if (!isOpeningRef.current) return;
      isOpeningRef.current = false;
      // A thread that fits does not scroll, and Android then never tells FlashList that its first rows are on screen.
      // At the limit the height may be missing or short of its texts, and says nothing about fitting.
      const isMeasured = holdsRef.current === 0 && heightRef.current > 0;
      if (isMeasured && heightRef.current <= viewportRef.current) void listRef.current?.scrollToIndex({ index: 0, animated: false });
      else pinToEnd();
      setIsOpening(false);
    });
  }, [listRef, pinToEnd, viewportRef]);
  const waitForQuiet = useCallback((): void => {
    clearTimeout(quietRef.current);
    if (!isOpeningRef.current || holdsRef.current > 0 || heightRef.current === 0) return;
    quietRef.current = setTimeout(show, OPENING_QUIET_MS);
  }, [show]);
  const hold = useCallback((): (() => void) => {
    holdsRef.current += 1;
    clearTimeout(quietRef.current);
    return () => {
      holdsRef.current -= 1;
      waitForQuiet();
    };
  }, [waitForQuiet]);
  const follow = useCallback(
    (contentHeight: number): void => {
      heightRef.current = contentHeight;
      if (!isOpeningRef.current) return;
      pinToEnd();
      waitForQuiet();
    },
    [pinToEnd, waitForQuiet],
  );
  useEffect(() => {
    if (!isOpeningRef.current) return;
    const limit = setTimeout(show, OPENING_MAX_MS);
    return () => {
      clearTimeout(limit);
      clearTimeout(quietRef.current);
    };
  }, [show]);
  return { isOpening, isPlacing, isOpeningRef, hold, follow };
}
