// Optimistic chat deletion mirroring the web app: snapshot in onMutate, rollback on error, invalidate after.

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { deleteWithFiles, discardUnsent } from "@/modules/chat/lib/attachmentFiles";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

interface DeleteChatContext {
  previous: ChatSummary[] | undefined;
}

export function useDeleteChat(): UseMutationResult<void, Error, ChatId> {
  const { chats, attachments } = useDb();
  const queryClient = useQueryClient();
  return useMutation<void, Error, ChatId, DeleteChatContext>({
    mutationFn: async (id) => {
      // A reply goes on when its chat is left, so a deleted chat has to stop its own.
      useStreamingStore.getState().abort(id);
      const drafts = useChatDraftsStore.getState();
      const unsent = drafts.files[id] ?? [];
      drafts.forget(id);
      await deleteWithFiles(attachments, id, () => chats.delete(id));
      void discardUnsent(attachments, unsent.map(({ uri }) => uri));
    },
    onMutate: async (id): Promise<DeleteChatContext> => {
      await queryClient.cancelQueries({ queryKey: queryKeys.chats() });

      const previous = queryClient.getQueryData<ChatSummary[]>(
        queryKeys.chats(),
      );
      if (previous) {
        queryClient.setQueryData<ChatSummary[]>(
          queryKeys.chats(),
          previous.filter((c) => c.id !== id),
        );
      }
      return { previous };
    },
    onSuccess: (_data, id) => {
      // Dropped only once the row is gone: an open screen re-reads on removal (useChat) and must find it missing.
      queryClient.removeQueries({ queryKey: queryKeys.chat(id) });
    },
    onError: (_error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.chats(), context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
    },
  });
}
