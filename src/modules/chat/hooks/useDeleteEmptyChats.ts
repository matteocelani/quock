// Deletes the empty drafts left by new-chat taps (/c creates a row on each) whenever `isEnabled` turns true.
// `keepId` spares the open chat, so its row is not removed under the composer's feet.

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";

export function useDeleteEmptyChats(isEnabled: boolean, keepId?: ChatId): void {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isEnabled) return;
    chats
      .deleteEmpty(keepId)
      .then((removed) => {
        if (removed > 0) void queryClient.invalidateQueries({ queryKey: queryKeys.chats(), exact: true });
      })
      .catch((err: unknown) => {
        console.warn("useDeleteEmptyChats: deleteEmpty failed", err);
      });
  }, [isEnabled, chats, queryClient, keepId]);
}
