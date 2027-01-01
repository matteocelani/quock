// Replies go on when their chat is left, but not past the account they were asked under: signing out, or changing
// account, stops them all. Signing in from a local session stops nothing, since its chats move to the account.
// The Mac keeps showing the last account's chats after a sign-out, so there only what the cloud was writing stops.

import { useEffect, useRef } from "react";
import type { AuthStatus } from "@/modules/auth/context/AuthContext";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export function useStopRepliesOnSignOut(accountId: string | undefined, status: AuthStatus): void {
  const previousRef = useRef<string | undefined>(accountId);
  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = accountId;
    if (previous !== undefined && previous !== accountId) useStreamingStore.getState().abortAll();
  }, [accountId]);
  const wasSignedInRef = useRef<boolean>(status === "authenticated");
  useEffect(() => {
    // "checking" says nothing yet.
    if (status === "unauthenticated" && wasSignedInRef.current) useStreamingStore.getState().abortCloud();
    if (status !== "checking") wasSignedInRef.current = status === "authenticated";
  }, [status]);
}
