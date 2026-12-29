// Orchestrates the Settings "Clear all chats" flow: chooser open state, the per-account vs device-wide wipe, and
// the failure toast. Composes the chat hooks for SettingsRoot.

import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useClearAllChats } from "@/modules/chat/hooks/useClearAllChats";
import {
  useDeleteDeviceData,
  useGetDeviceStorageBytes,
} from "@/modules/chat/hooks/useDeviceStorage";
import { clearChatsFailedToast } from "@/lib/hooks/toastCatalog";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";

export interface UseClearChatsResult {
  isChooserOpen: boolean;
  openChooser: () => void;
  closeChooser: () => void;
  clearMine: () => void;
  clearDevice: () => void;
  // This account's chat bytes (the sidebar figure) and the device-wide total across every account.
  totalChatBytes: number;
  deviceBytes: number;
}

export function useClearChats(): UseClearChatsResult {
  const [isChooserOpen, setIsChooserOpen] = useState<boolean>(false);
  const { clearAll } = useClearAllChats();
  const { clearDeviceData } = useDeleteDeviceData();
  // Same `useChats` cache as the sidebar list — figure stays in sync after delete/rename without an extra query.
  const chatsQuery = useChats();
  const totalChatBytes = useMemo(
    () => (chatsQuery.data ?? []).reduce((sum, c) => sum + c.sizeBytes, 0),
    [chatsQuery.data],
  );
  // Device-wide total (all accounts) for the "clear all data" confirm + row.
  const deviceBytes = useGetDeviceStorageBytes().data ?? 0;
  const queryClient = useQueryClient();
  // Settings may be drawn long before it is opened, so sizes read back then are read again when it comes on screen.
  useFocusEffect(
    useCallback((): void => {
      for (const queryKey of [queryKeys.chats(), queryKeys.deviceStorage()])
        void queryClient.refetchQueries({ queryKey, exact: true, stale: true }, { cancelRefetch: false });
    }, [queryClient]),
  );
  const toast = useToast();
  const openChooser = useCallback((): void => {
    setIsChooserOpen(true);
  }, []);
  const closeChooser = useCallback((): void => {
    setIsChooserOpen(false);
  }, []);
  // clearAll/clearDeviceData (react-query mutations) + toast get a fresh identity each render. Behind refs so the
  // chooser callbacks keep a stable identity across renders.
  const clearAllRef = useRef(clearAll);
  const clearDeviceDataRef = useRef(clearDeviceData);
  const toastRef = useRef(toast);
  clearAllRef.current = clearAll;
  clearDeviceDataRef.current = clearDeviceData;
  toastRef.current = toast;
  // Try Again re-runs the choice that failed; set below, once both callbacks exist.
  const retryClearMineRef = useRef<() => void>(() => undefined);
  const retryClearDeviceRef = useRef<() => void>(() => undefined);
  // The chooser IS the confirmation, so a choice deletes straight away — no second dialog.
  const clearMine = useCallback((): void => {
    setIsChooserOpen(false);
    void (async (): Promise<void> => {
      try {
        await clearAllRef.current();
      } catch (err) {
        console.warn("useClearChats: failed to clear chats", err);
        toastRef.current(clearChatsFailedToast(() => retryClearMineRef.current()));
      }
    })();
  }, []);
  const clearDevice = useCallback((): void => {
    setIsChooserOpen(false);
    void (async (): Promise<void> => {
      try {
        await clearDeviceDataRef.current();
      } catch (err) {
        console.warn("useClearChats: failed to clear device data", err);
        toastRef.current(clearChatsFailedToast(() => retryClearDeviceRef.current()));
      }
    })();
  }, []);
  retryClearMineRef.current = clearMine;
  retryClearDeviceRef.current = clearDevice;
  return useMemo<UseClearChatsResult>(
    () => ({
      isChooserOpen,
      openChooser,
      closeChooser,
      clearMine,
      clearDevice,
      totalChatBytes,
      deviceBytes,
    }),
    [
      isChooserOpen,
      openChooser,
      closeChooser,
      clearMine,
      clearDevice,
      totalChatBytes,
      deviceBytes,
    ],
  );
}
