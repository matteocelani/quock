// Whether the open chat is still empty: Home. The header dims New chat there, because the chat you are in is already new.
// Reads the chat's cache without fetching, since ChatHome owns that query and the header only follows it.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { ChatId } from "@/lib/types/ids";

export function useIsNewChat(chatId: ChatId | null): boolean {
  const queryClient = useQueryClient();
  // A cache subscription, not a second useQuery: an observer with a skipToken queryFn on ChatHome's own key let an
  // invalidation (a rename) refetch through those options and throw "Attempted to invoke queryFn when set to skipToken".
  const subscribe = useCallback(
    (onChange: () => void): (() => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  const getCount = useCallback(
    (): number | undefined =>
      chatId === null ? undefined : queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId))?.messages.length,
    [chatId, queryClient],
  );
  const count = useSyncExternalStore(subscribe, getCount);
  // No row yet (on /c) reads as new. A chat still loading, failed or gone is not: its New chat stays live, as drawn.
  return chatId === null || count === 0;
}
