// Whether the open chat is still empty: Home. The header dims New chat there, because the chat you are in is already new.
// Reads the chat's cache without fetching, since ChatHome owns that query and the header only follows it.

import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { ChatId } from "@/lib/types/ids";

export function useIsNewChat(chatId: ChatId | null): boolean {
  const queryClient = useQueryClient();
  // A cache subscription, not a second useQuery: an observer with a skipToken queryFn on ChatHome's own key let an
  // invalidation (a rename) refetch through those options and throw "Attempted to invoke queryFn when set to skipToken".
  // Only this chat's data changes: a query another hook builds during render fires "added" there, and reacting to it
  // updated the header mid-render ("Cannot update a component while rendering a different component").
  const subscribe = useCallback(
    (onChange: () => void): (() => void) =>
      queryClient.getQueryCache().subscribe((event) => {
        if (chatId === null || (event.type !== "updated" && event.type !== "removed")) return;
        if (event.query.queryHash === hashKey(queryKeys.chat(chatId))) onChange();
      }),
    [chatId, queryClient],
  );
  // A first read still in flight is "loading", told apart from a chat that failed or is gone.
  const getState = useCallback((): "new" | "notNew" | "loading" => {
    if (chatId === null) return "new";
    const key = queryKeys.chat(chatId);
    const count = queryClient.getQueryData<UseChatData>(key)?.messages.length;
    if (count !== undefined) return count === 0 ? "new" : "notNew";
    const status = queryClient.getQueryState(key)?.status;
    return status === undefined || status === "pending" ? "loading" : "notNew";
  }, [chatId, queryClient]);
  const state = useSyncExternalStore(subscribe, getState);
  // No row yet (on /c) reads as new. A chat failed or gone is not: its New chat stays live, as drawn. While a chat
  // loads the last answer holds, so going from one empty chat to another does not swap the header twice.
  const [settled, setSettled] = useState<boolean>(false);
  useEffect(() => {
    if (state !== "loading") setSettled(state === "new");
  }, [state]);
  return state === "loading" ? settled : state === "new";
}
