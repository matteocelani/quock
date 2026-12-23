// Signing in after a local session keeps the chats made without an account: they move under the account that signs in.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import {
  adoptLocalChatsFailedToast,
  adoptLocalMemoryFailedToast,
} from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useAuthContext } from "@/modules/auth/context/AuthContext";

export function useAdoptLocalChats(): void {
  const { user } = useAuthContext();
  const { chats, memory } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  // Try Again bumps it, which runs the move once more.
  const [attempt, setAttempt] = React.useState(0);
  const accountId = user?.id;
  React.useEffect(() => {
    if (accountId === undefined || accountId === "") return;
    let isCancelled = false;
    (async (): Promise<void> => {
      try {
        const moved = await chats.adoptLocal(accountId);
        // Chats already moved must still reach the drawer, so a memory failure does not skip the refresh below.
        try {
          await memory.adoptLocal(accountId);
          await queryClient.invalidateQueries({ queryKey: queryKeys.memoryFacts() });
        } catch (err) {
          console.warn("useAdoptLocalChats: could not adopt local memory", err);
          if (!isCancelled) toast(adoptLocalMemoryFailedToast(() => setAttempt((n) => n + 1)));
        }
        if (isCancelled || moved === 0) return;
        await queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
        await queryClient.invalidateQueries({ queryKey: queryKeys.chatRoot() });
      } catch (err) {
        console.warn("useAdoptLocalChats: could not adopt local chats", err);
        if (!isCancelled) toast(adoptLocalChatsFailedToast(() => setAttempt((n) => n + 1)));
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [accountId, attempt, chats, memory, queryClient, toast]);
}
