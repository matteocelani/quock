// "Use in New Chat": a chat that starts pinned to this model, while the default stays what it was.

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useCreateChat } from "@/modules/chat/hooks/useCreateChat";
import type { CloudModel } from "@/modules/models/api/models";

export function useStartChatWith(): (model: CloudModel) => void {
  const router = useRouter();
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const { mutateAsync } = useCreateChat();
  return useCallback(
    (model: CloudModel): void => {
      const start = async (): Promise<void> => {
        const chatId = await mutateAsync();
        await chats.setModel(chatId, model.name);
        queryClient.setQueryData(queryKeys.chatModel(chatId), model.name);
        router.replace(`/c/${chatId}`);
      };
      // The creator route tries again and owns the notice of a chat that could not be made.
      start().catch((err: unknown) => {
        console.warn("useStartChatWith: the chat was not created", err);
        router.replace("/c");
      });
    },
    [chats, mutateAsync, queryClient, router],
  );
}
