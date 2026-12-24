// Undo on the memory line under a reply: reverts only that change, in the memory store, and hides the line.

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { DbMemoryChange } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { factChangeFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { MEMORY_MAX_FACTS } from "@/lib/constants/magic-numbers";

export function useUpdateMemoryChangeUndone(
  chatId: ChatId,
): UseMutationResult<void, Error, DbMemoryChange> {
  const { memory, extras } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  const mutation = useMutation<void, Error, DbMemoryChange>({
    mutationFn: async (change): Promise<void> => {
      if (change.kind === "saved") {
        if (change.factId !== null) await memory.remove(change.factId);
      } else {
        await memory.add(change.content, MEMORY_MAX_FACTS);
      }
      await extras.markMemoryChangeUndone(change.id);
    },
    onSuccess: () => {
      queryClient
        .invalidateQueries({ queryKey: queryKeys.messageExtras(chatId) })
        .catch((err: unknown) => {
          console.warn("useUpdateMemoryChangeUndone: refresh failed", err);
        });
      queryClient
        .invalidateQueries({ queryKey: queryKeys.memoryFacts() })
        .catch((err: unknown) => {
          console.warn("useUpdateMemoryChangeUndone: facts refresh failed", err);
        });
    },
    // A failed undo leaves the fact as it was, still riding every request, so the person has to hear about it.
    onError: (err, change) => {
      console.warn("useUpdateMemoryChangeUndone: undo failed", err);
      const verb = change.kind === "saved" ? "forget" : "save";
      toast(factChangeFailedToast(verb, "that fact", (): void => mutation.mutate(change)));
    },
  });
  return mutation;
}
