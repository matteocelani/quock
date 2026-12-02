// Signing in after a local session keeps the chats made without an account: they move under the account that signs in.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useAuthContext } from "@/modules/auth/context/AuthContext";

export function useAdoptLocalChats(): void {
  const { user } = useAuthContext();
  const { chats, memory } = useDb();
  const queryClient = useQueryClient();
  const accountId = user?.id;
  React.useEffect(() => {
    if (accountId === undefined || accountId === "") return;
    let isCancelled = false;
    (async (): Promise<void> => {
      try {
        const moved = await chats.adoptLocal(accountId);
        await memory.adoptLocal(accountId);
        if (isCancelled || moved === 0) return;
        await queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
        await queryClient.invalidateQueries({ queryKey: queryKeys.chatRoot() });
      } catch (err) {
        console.warn("useAdoptLocalChats: could not adopt local chats", err);
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [accountId, chats, memory, queryClient]);
}
