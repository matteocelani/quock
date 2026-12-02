// A finished reply in a chat that is not the open one leaves the unread dot on its drawer row.

import type { QueryClient } from "@tanstack/react-query";
import type { ChatRepository } from "@/lib/db/chatRepository";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";
import { useActiveChatStore } from "@/modules/chat/stores/activeChat.store";

export async function markReplyUnread(
  chats: ChatRepository,
  queryClient: QueryClient,
  chatId: ChatId,
): Promise<void> {
  if (useActiveChatStore.getState().chatId === chatId) return;
  try {
    await chats.setUnread(chatId, true);
    await queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
  } catch (err) {
    console.warn("markReplyUnread: failed", err);
  }
}
