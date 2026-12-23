// Switches the reply a pager shows. The row swaps in the chosen version, so the cache only has to replace that row.

import React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { versionSwitchFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";

export function useUpdateMessageVersion(
  chatId: ChatId,
): (messageId: MessageId, index: number) => void {
  const { messages } = useDb();
  const queryClient = useQueryClient();
  const isStreaming = useIsStreaming(chatId);
  const toast = useToast();
  return React.useCallback(
    function select(messageId: MessageId, index: number): void {
      // The streaming row is the one being written; a swap now would race the flush.
      if (isStreaming) return;
      messages
        .selectVersion(messageId, index)
        .then((picked) => {
          if (picked === null) return;
          queryClient.setQueryData<UseChatData>(
            queryKeys.chat(chatId),
            (old) =>
              old === undefined
                ? old
                : {
                    ...old,
                    messages: old.messages.map((m) =>
                      m.id === picked.id ? picked : m,
                    ),
                  },
          );
        })
        .catch((err: unknown) => {
          console.warn("useUpdateMessageVersion: switch failed", err);
          toast(versionSwitchFailedToast(() => select(messageId, index)));
        });
    },
    [chatId, isStreaming, messages, queryClient, toast],
  );
}
