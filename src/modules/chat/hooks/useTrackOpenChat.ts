// Marks a chat as the one on screen and clears its unread dot, which opening it has just answered.

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatSummary } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";
import { useActiveChatStore } from "@/modules/chat/stores/activeChat.store";

export function useTrackOpenChat(chatId: ChatId): void {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const setActiveChat = useActiveChatStore((s) => s.setActiveChat);
  useEffect(() => {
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
  }, [chatId, chats, queryClient, setActiveChat]);
}
