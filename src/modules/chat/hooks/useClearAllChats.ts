// Clears every chat from local SQLite by iterating the list; drops every per-chat cache, whatever came of it.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import React from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { runEveryStep } from "@/lib/eraseSteps";
import { dropChatQueries } from "@/lib/hooks/dropChatQueries";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { forgetAnswers } from "@/lib/notifications/answerNotification";
import { scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import type { ChatId } from "@/lib/types/ids";
import { sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { forgetRequests } from "@/modules/chat/lib/backgroundAssertion";
import { newChatDraftKey, useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export interface UseClearAllChatsResult {
  clearAll: () => Promise<void>;
  isPending: boolean;
}

export function useClearAllChats(): UseClearAllChatsResult {
  const queryClient = useQueryClient();
  const db = useDb();
  const mutation = useMutation({
    mutationFn: async (): Promise<void> => {
      useStreamingStore.getState().abortAll();
      let deleted: readonly ChatId[] = [];
      const deleteChats = async (): Promise<void> => {
        for (const { id } of await db.chats.list()) {
          useChatDraftsStore.getState().forget(id);
          await db.chats.delete(id);
          deleted = [...deleted, id];
        }
        useChatDraftsStore.getState().forget(newChatDraftKey(useOllamaPrefsStore.getState().lastAccountId));
      };
      // Once, after the loop — never per chat: VACUUM rebuilds the whole file, so N of them would be N rewrites.
      const reclaimSpace = (): Promise<void> => db.chats.reclaimSpace();
      // Another account's chats stay on the phone, and so do their banners.
      const forgetBanners = (): Promise<void> => forgetAnswers(deleted);
      // The drafts sat in the preferences, whose file keeps what was removed until it is scrubbed.
      await runEveryStep([deleteChats, reclaimSpace, forgetRequests, forgetBanners, scrubRemovedPreferences]);
    },
    // Also after a failure: the chats deleted before it are gone, and their files go with them.
    onSettled: () => {
      dropChatQueries(queryClient);
      // Clearing this account's chats shrinks the device-wide total shown on the "clear all data" row.
      queryClient.invalidateQueries({ queryKey: queryKeys.deviceStorage() });
      void sweepAttachmentFiles(db.attachments);
    },
  });

  const clearAll = React.useCallback(
    (): Promise<void> => mutation.mutateAsync(),
    [mutation],
  );
  return React.useMemo<UseClearAllChatsResult>(
    () => ({ clearAll, isPending: mutation.isPending }),
    [clearAll, mutation.isPending],
  );
}
