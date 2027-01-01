// Clear chats in the Mac's Settings window: the figures, and the two deletions its alert offers. Apart from
// useClearChats, which follows the focus of a pushed page; this window has none.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import { clearChatsFailedToast } from "@/lib/hooks/toastCatalog";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useClearAllChats } from "@/modules/chat/hooks/useClearAllChats";
import { useDeleteDeviceData, useGetDeviceStorageBytes } from "@/modules/chat/hooks/useDeviceStorage";

export interface UseClearMacChatsResult {
  // Every account's chats on this Mac.
  bytes: number;
  // Some of them belong to an account other than the one on screen.
  hasOthers: boolean;
  clearMine: () => void;
  clearEveryone: () => void;
}

export function useClearMacChats(): UseClearMacChatsResult {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { clearAll } = useClearAllChats();
  const { clearDeviceData } = useDeleteDeviceData();
  const { data: chats } = useChats();
  const bytes = useGetDeviceStorageBytes(true).data ?? 0;
  const mine = useMemo(() => (chats ?? []).reduce((sum, chat) => sum + chat.sizeBytes, 0), [chats]);
  // Read again with the total: read apart, one account could seem to use more than all.
  useEffect(() => {
    void queryClient.refetchQueries({ queryKey: queryKeys.chats(), exact: true }, { cancelRefetch: false });
  }, [queryClient]);
  const clear = useCallback(
    (remove: () => Promise<void>): void => {
      const run = (): void => {
        remove().catch((err: unknown) => {
          console.warn("useClearMacChats: failed to clear chats", err);
          toast(clearChatsFailedToast(run));
        });
      };
      run();
    },
    [toast],
  );
  return {
    bytes,
    hasOthers: chats !== undefined && bytes > mine,
    clearMine: (): void => clear(clearAll),
    clearEveryone: (): void => clear(clearDeviceData),
  };
}
