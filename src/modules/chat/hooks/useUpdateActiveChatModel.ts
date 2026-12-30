// Pins a model, by name, to the chat on screen when it is called: a toast's Use can outlive the screen that raised it.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { switchModelFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useShellStoreApi } from "@/lib/stores/shell.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";

export function useUpdateActiveChatModel(): (model: string) => void {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const shell = useShellStoreApi();
  const toast = useToast();
  return useCallback(
    function pin(model: string): void {
      const chatId = shell.getState().activeChatId;
      if (chatId === null) return;
      const previous = queryClient.getQueryData<string | null>(queryKeys.chatModel(chatId));
      queryClient.setQueryData(queryKeys.chatModel(chatId), model);
      chats.setModel(chatId, model).catch((err: unknown) => {
        console.warn("useUpdateActiveChatModel: could not use the model", err);
        queryClient.setQueryData(queryKeys.chatModel(chatId), previous ?? null);
        toast(switchModelFailedToast(formatModelName(model), () => pin(model)));
      });
    },
    [chats, queryClient, shell, toast],
  );
}
