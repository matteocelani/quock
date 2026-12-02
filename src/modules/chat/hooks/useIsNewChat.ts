// Whether the open chat is still empty: Home. The header dims New chat there, because the chat you are in is already new.
// Reads the chat's cache without fetching, since ChatHome owns that query and the header only follows it.

import { skipToken, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { asChatId, type ChatId } from "@/lib/types/ids";

const NO_CHAT = asChatId("");

export function useIsNewChat(chatId: ChatId | null): boolean {
  const { data } = useQuery<UseChatData, Error, number>({
    queryKey: queryKeys.chat(chatId ?? NO_CHAT),
    queryFn: skipToken,
    select: (chat) => chat.messages.length,
  });
  // No row yet (on /c, or the cache not filled) reads as new, which is also what the header shows while one is created.
  return chatId === null || data === undefined || data === 0;
}
