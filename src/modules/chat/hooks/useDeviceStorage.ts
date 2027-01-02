// Device-wide chat storage (ALL accounts on this device): the total bytes shown on the "clear all data" confirm,
// plus the nuke that frees it. Distinct from useClearAllChats, which is scoped to the signed-in account.

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import React from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { runEveryStep } from "@/lib/eraseSteps";
import { dropChatQueries } from "@/lib/hooks/dropChatQueries";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { forgetAnswers } from "@/lib/notifications/answerNotification";
import { scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";
import { clearAttachmentBase64Cache } from "@/modules/chat/lib/attachmentBase64";
import { sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { forgetRequests } from "@/modules/chat/lib/backgroundAssertion";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

// Reads every row of every chat, so only while the figure can be seen, but then always anew: a message may have been sent since.
export function useGetDeviceStorageBytes(isOnScreen: boolean): UseQueryResult<number, Error> {
  const { chats } = useDb();
  return useQuery<number, Error>({
    queryKey: queryKeys.deviceStorage(),
    queryFn: () => chats.getDeviceTotalSize(),
    enabled: isOnScreen,
    staleTime: 0,
  });
}

export interface UseDeleteDeviceDataResult {
  clearDeviceData: () => Promise<void>;
  isPending: boolean;
}

export function useDeleteDeviceData(): UseDeleteDeviceDataResult {
  const queryClient = useQueryClient();
  const { chats, attachments } = useDb();
  const mutation = useMutation({
    mutationFn: (): Promise<void> => {
      useStreamingStore.getState().abortAll();
      useChatDraftsStore.getState().forgetAll();
      // The drafts sat in the preferences, whose file keeps what was removed until it is scrubbed.
      return runEveryStep([() => chats.clearAllDevice(), forgetRequests, () => forgetAnswers(), scrubRemovedPreferences]);
    },
    // Also after a failure: the rows may be gone all the same, and what stays is read again.
    onSettled: () => {
      // The rows are gone, so the base64 an attachment was encoded into must go too — it is keyed by a row id that
      // no longer exists, and nothing else would evict it before the process ends.
      clearAttachmentBase64Cache();
      // Every account's chats are gone, so drop every chat cache + the storage figure.
      dropChatQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.deviceStorage() });
      void sweepAttachmentFiles(attachments);
    },
  });
  const clearDeviceData = React.useCallback(
    (): Promise<void> => mutation.mutateAsync(),
    [mutation],
  );
  return React.useMemo<UseDeleteDeviceDataResult>(
    () => ({ clearDeviceData, isPending: mutation.isPending }),
    [clearDeviceData, mutation.isPending],
  );
}
