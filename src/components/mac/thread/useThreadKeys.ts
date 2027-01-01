// The keys that move a thread, from a reply that has the focus or from the composer under it.

import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useEffect } from "react";
import { registerMacCommands } from "@/components/mac/commandRegistry";
import { macThread } from "@/lib/design/tokens/components/macThread";
import type { DbMessage } from "@/lib/db/types";
import type { MacKey } from "@/lib/mac/MacKeys";

export const THREAD_KEYS: readonly MacKey[] = ["space", "shiftSpace", "pageUp", "pageDown", "home", "end"];
const PAGE_UP: ReadonlySet<string> = new Set<MacKey>(["pageUp", "shiftSpace"]);
const PAGE_DOWN: ReadonlySet<string> = new Set<MacKey>(["pageDown", "space"]);

// What the composer hands over, so that it reaches the thread it stands on.
export function threadKeyCommand(key: MacKey): string {
  return `thread.${key}`;
}

export interface ThreadKeysOptions {
  listRef: RefObject<FlashListRef<DbMessage> | null>;
  viewportRef: RefObject<number>;
  // What the toolbar and the composer cover of the list.
  coveredHeight: number;
  setFollow: (isFollowing: boolean) => void;
  scrollToLatest: () => void;
}

const NO_LIST: Partial<ThreadKeysOptions> = {};

export function useThreadKeys(options: ThreadKeysOptions | undefined): (key: MacKey) => void {
  const { listRef, viewportRef, coveredHeight = 0, setFollow, scrollToLatest } = options ?? NO_LIST;
  const handleKey = useCallback(
    (key: MacKey): void => {
      const list = listRef?.current;
      if (list === null || list === undefined || viewportRef === undefined) return;
      if (key === "end") {
        scrollToLatest?.();
        return;
      }
      const offset = list.getAbsoluteLastScrollOffset();
      const last = list.getFirstItemOffset() + list.getChildContainerDimensions().height - viewportRef.current;
      // A little of the page left behind stays in sight, to find the place again.
      const page = Math.max(0, viewportRef.current - coveredHeight - macThread.pageOverlap);
      const target = PAGE_UP.has(key) ? offset - page : PAGE_DOWN.has(key) ? offset + page : 0;
      if (target >= last) {
        scrollToLatest?.();
        return;
      }
      setFollow?.(false);
      list.scrollToOffset({ offset: Math.max(0, target), animated: true });
    },
    [coveredHeight, listRef, scrollToLatest, setFollow, viewportRef],
  );
  useEffect(() => {
    return registerMacCommands((id) => {
      const key = THREAD_KEYS.find((name) => threadKeyCommand(name) === id);
      if (key === undefined) return false;
      handleKey(key);
      return true;
    });
  }, [handleKey]);
  return handleKey;
}
