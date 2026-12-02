// Confirmation-gated AI-data revoke (wipe chats and memory, sign out, clear consent), extracted from AiDataView so the
// destructive action never fires on a stray tap and the published dialog node keeps a stable identity.

import { useCallback, useMemo, useRef, useState } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useDeleteDeviceData } from "@/modules/chat/hooks/useDeviceStorage";
import { useSignOut } from "@/modules/auth/hooks/useAuth";

export interface UseRevokeAiConsentResult {
  isConfirmOpen: boolean;
  openConfirm: () => void;
  closeConfirm: () => void;
  // Dismiss the dialog, then wipe chats and memory + sign out + clear consent.
  confirmRevoke: () => void;
}

export function useRevokeAiConsent(): UseRevokeAiConsentResult {
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const { memory } = useDb();
  const { clearDeviceData } = useDeleteDeviceData();
  const { signOut } = useSignOut();
  const revokeAiConsent = useSettingsStore((s) => s.revokeAiConsent);
  const toast = useToast();
  // clearDeviceData/signOut (react-query mutations) + toast get a fresh identity each render. Behind refs so
  // `confirmRevoke` stays stable and the dialog props stay stable.
  const clearDeviceDataRef = useRef(clearDeviceData);
  const signOutRef = useRef(signOut);
  const revokeAiConsentRef = useRef(revokeAiConsent);
  const toastRef = useRef(toast);
  clearDeviceDataRef.current = clearDeviceData;
  signOutRef.current = signOut;
  revokeAiConsentRef.current = revokeAiConsent;
  toastRef.current = toast;
  const retryRef = useRef<() => void>(() => undefined);
  const openConfirm = useCallback((): void => {
    setIsConfirmOpen(true);
  }, []);
  const closeConfirm = useCallback((): void => {
    setIsConfirmOpen(false);
  }, []);
  // Wipe + sign out FIRST, then clear consent — a failed reset surfaces a toast instead of
  // silently leaving data behind while the consent gate implies the reset succeeded.
  const confirmRevoke = useCallback((): void => {
    setIsConfirmOpen(false);
    void (async (): Promise<void> => {
      try {
        // Facts first, so the VACUUM at the end of the chat wipe also reclaims the pages they sat on.
        await memory.clearAllDevice();
        await clearDeviceDataRef.current();
        await signOutRef.current();
        // Again after sign-out: a reply still streaming may have saved a fact while the wipe ran.
        await memory.clearAllDevice();
      } catch (err) {
        console.warn("useRevokeAiConsent: revoke reset failed", err);
        toastRef.current({
          title: "Couldn't delete all data.",
          description: "Check your connection, then try again.",
          tone: "error",
          action: { label: "Try Again", onPress: (): void => retryRef.current() },
        });
        return;
      }
      revokeAiConsentRef.current();
    })();
  }, [memory]);
  retryRef.current = confirmRevoke;
  return useMemo<UseRevokeAiConsentResult>(
    () => ({ isConfirmOpen, openConfirm, closeConfirm, confirmRevoke }),
    [isConfirmOpen, openConfirm, closeConfirm, confirmRevoke],
  );
}
