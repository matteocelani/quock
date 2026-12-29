// Replies go on when their chat is left, but not past the account they were asked under: signing out, or changing
// account, stops them all. Signing in from a local session stops nothing, since its chats move to the account.

import { useEffect, useRef } from "react";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export function useStopRepliesOnSignOut(accountId: string | undefined): void {
  const previousRef = useRef<string | undefined>(accountId);
  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = accountId;
    if (previous !== undefined && previous !== accountId) useStreamingStore.getState().abortAll();
  }, [accountId]);
}
