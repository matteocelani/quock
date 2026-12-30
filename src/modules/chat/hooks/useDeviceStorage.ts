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
import { queryKeys } from "@/lib/hooks/queryKeys";
import { clearAttachmentBase64Cache } from "@/modules/chat/lib/attachmentBase64";
import { sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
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
      return chats.clearAllDevice();
    },
    onSuccess: () => {
      // The rows are gone, so the base64 an attachment was encoded into must go too — it is keyed by a row id that
      // no longer exists, and nothing else would evict it before the process ends.
      clearAttachmentBase64Cache();
      // Every account's chats are gone, so drop every chat cache + the storage figure.
      queryClient.removeQueries({ queryKey: queryKeys.chats() });
      queryClient.removeQueries({ queryKey: queryKeys.chatRoot() });
      queryClient.removeQueries({ queryKey: queryKeys.deviceStorage() });
    },
    onSettled: () => {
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
