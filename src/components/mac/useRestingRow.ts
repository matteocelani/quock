// The row the arrows stopped on, which opens once they rest: running down the list must not open every chat on the way.

import { useEffect, useMemo, useRef } from "react";
import type { SidebarChatItem } from "@/components/mac/sidebarItems";
import { macWindow } from "@/lib/design/tokens/components/mac";

export interface RestingRow {
  wait: (item: SidebarChatItem, open: () => void) => void;
  // Nothing opens by itself after this; gives back the row that was about to, if any.
  stop: () => SidebarChatItem | null;
}

export function useRestingRow(): RestingRow {
  const waiting = useRef<{ item: SidebarChatItem; timer: ReturnType<typeof setTimeout> } | null>(null);
  const row = useMemo<RestingRow>(() => {
    const stop = (): SidebarChatItem | null => {
      const stopped = waiting.current;
      waiting.current = null;
      if (stopped !== null) clearTimeout(stopped.timer);
      return stopped?.item ?? null;
    };
    return {
      stop,
      wait: (item, open): void => {
        stop();
        const timer = setTimeout(() => {
          waiting.current = null;
          open();
        }, macWindow.selectRestMs);
        waiting.current = { item, timer };
      },
    };
  }, []);
  useEffect(() => (): void => void row.stop(), [row]);
  return row;
}
