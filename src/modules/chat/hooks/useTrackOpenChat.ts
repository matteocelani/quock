// Marks a chat as the one this window shows and clears its unread dot, which opening it has just answered.

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatSummary } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";
import { useShellStore } from "@/lib/stores/shell.store";

export function useTrackOpenChat(chatId: ChatId, isEnabled = true): void {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const setActiveChat = useShellStore((s) => s.setActiveChat);
  useEffect(() => {
    if (!isEnabled) return undefined;
    setActiveChat(chatId);
    // A list already in the cache that shows no dot has nothing to clear; a cold cache writes to be sure.
    const cached = queryClient
      .getQueryData<ChatSummary[]>(queryKeys.chats())
      ?.find((c) => c.id === chatId);
    if (cached === undefined || cached.isUnread) {
      chats
        .setUnread(chatId, false)
        .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.chats() }))
        .catch((err: unknown) => {
          console.warn("useTrackOpenChat: failed to clear unread", err);
        });
    }
    return (): void => setActiveChat(null);
  }, [chatId, chats, isEnabled, queryClient, setActiveChat]);
}
