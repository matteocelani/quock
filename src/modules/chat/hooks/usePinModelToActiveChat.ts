// Pins a model, by name, to the chat on screen when it is called: a toast's Use can outlive the screen that raised it.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useShellStoreApi } from "@/lib/stores/shell.store";

export function usePinModelToActiveChat(): (model: string) => void {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const shell = useShellStoreApi();
  return useCallback(
    (model: string): void => {
      const chatId = shell.getState().activeChatId;
      if (chatId === null) return;
      const previous = queryClient.getQueryData<string | null>(queryKeys.chatModel(chatId));
      queryClient.setQueryData(queryKeys.chatModel(chatId), model);
      chats.setModel(chatId, model).catch((err: unknown) => {
        console.warn("usePinModelToActiveChat: could not use the model", err);
        queryClient.setQueryData(queryKeys.chatModel(chatId), previous ?? null);
      });
    },
    [chats, queryClient, shell],
  );
}
