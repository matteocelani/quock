import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { shallow } from "zustand/shallow";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { chatFacts, NO_CHAT_FACTS, type ChatFacts } from "@/modules/chat/lib/chatFacts";

// Reads the chat the screen already loaded; renders only when a fact changes, never at every token. A cache
// subscription as in useIsNewChat: a second observer without a fetch would break the chat's own refetch.
export function useChatFacts(chatId: ChatId | null): ChatFacts {
  const queryClient = useQueryClient();
  const last = useRef<ChatFacts>(NO_CHAT_FACTS);
  const subscribe = useCallback(
    (onChange: () => void): (() => void) =>
      queryClient.getQueryCache().subscribe((event) => {
        if (chatId === null || (event.type !== "updated" && event.type !== "removed")) return;
        if (event.query.queryHash === hashKey(queryKeys.chat(chatId))) onChange();
      }),
    [chatId, queryClient],
  );
  const getFacts = useCallback((): ChatFacts => {
    const data = chatId === null ? undefined : queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId));
    const next = data === undefined ? NO_CHAT_FACTS : chatFacts(data.messages);
    if (!shallow(last.current, next)) last.current = next;
    return last.current;
  }, [chatId, queryClient]);
  return useSyncExternalStore(subscribe, getFacts);
}
