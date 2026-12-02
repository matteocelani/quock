// Branches a chat at one message into a new chat that remembers its parent; the source chat is left untouched.

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { branchTitle } from "@/modules/chat/lib/branchTitle";

export interface CreateForkInput {
  sourceId: ChatId;
  upToMessageId: MessageId;
}

// The title rides along so the "Branch ready" toast can name the chat without another read.
export interface CreatedFork {
  id: ChatId;
  title: string;
}

export function useCreateFork(): UseMutationResult<
  CreatedFork,
  Error,
  CreateForkInput
> {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  return useMutation<CreatedFork, Error, CreateForkInput>({
    mutationFn: async ({ sourceId, upToMessageId }): Promise<CreatedFork> => {
      const source = await chats.get(sourceId);
      if (source === null) {
        throw new Error("useCreateFork: source chat not found");
      }
      const title = branchTitle(source.title);
      const id = await chats.fork(sourceId, upToMessageId, title);
      return { id, title };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
    },
  });
}
