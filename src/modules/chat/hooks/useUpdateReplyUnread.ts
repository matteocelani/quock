// A finished reply in a chat this window is not showing leaves the unread dot on its drawer row.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useShellStoreApi } from "@/lib/stores/shell.store";
import type { ChatId } from "@/lib/types/ids";

// The open chat is read when the reply lands, not when it was sent: the person may have moved on meanwhile.
export function useUpdateReplyUnread(): (chatId: ChatId) => Promise<void> {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const shell = useShellStoreApi();
  return useCallback(
    async (chatId: ChatId): Promise<void> => {
      if (shell.getState().activeChatId === chatId) return;
      try {
        await chats.setUnread(chatId, true);
        await queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
      } catch (err) {
        console.warn("markReplyUnread: failed", err);
      }
    },
    [chats, queryClient, shell],
  );
}
