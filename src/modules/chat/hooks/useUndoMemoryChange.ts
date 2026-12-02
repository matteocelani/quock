// Undo on the memory line under a reply: reverts only that change, in the memory store, and hides the line.

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { DbMemoryChange } from "@/lib/db/types";
import { asFactId, type ChatId } from "@/lib/types/ids";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { MEMORY_MAX_FACTS } from "@/modules/chat/constants";

export function useUndoMemoryChange(
  chatId: ChatId,
): UseMutationResult<void, Error, DbMemoryChange> {
  const { memory, extras } = useDb();
  const queryClient = useQueryClient();
  return useMutation<void, Error, DbMemoryChange>({
    mutationFn: async (change): Promise<void> => {
      if (change.kind === "saved") {
        if (change.factId !== null) await memory.remove(asFactId(change.factId));
      } else {
        await memory.add(change.content, MEMORY_MAX_FACTS);
      }
      await extras.markMemoryChangeUndone(change.id);
    },
    onSuccess: () => {
      queryClient
        .invalidateQueries({ queryKey: queryKeys.messageExtras(chatId) })
        .catch((err: unknown) => {
          console.warn("useUndoMemoryChange: refresh failed", err);
        });
    },
  });
}
