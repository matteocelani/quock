// Whether the reply that starts is one to jump to. A reply that goes on from its own text, or that starts over by itself
// after a pause cut it before its first word, leaves whoever scrolled up where they were.

import { useRef, type RefObject } from "react";
import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";

export function useIsFreshReply(last: DbMessage | undefined): RefObject<boolean> {
  const cutIdRef = useRef<MessageId | null>(null);
  // Kept while the row is on its way to streaming: that is when the list asks.
  if (last?.status !== "pending" && last?.status !== "streaming") {
    cutIdRef.current = last?.status === "interrupted" ? last.id : null;
  }
  const isFreshRef = useRef<boolean>(true);
  isFreshRef.current = last === undefined || (last.content === "" && last.id !== cutIdRef.current);
  return isFreshRef;
}
