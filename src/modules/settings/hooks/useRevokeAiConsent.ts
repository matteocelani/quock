// Confirmation-gated AI-data revoke (wipe chats and memory, sign out, clear consent), extracted from AiDataView so the
// destructive action never fires on a stray tap and the published dialog node keeps a stable identity.

import { Image } from "expo-image";
import { useCallback, useMemo, useRef, useState } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { isMac } from "@/lib/device/idiom";
import { runEveryStep } from "@/lib/eraseSteps";
import { useToast } from "@/lib/hooks/useToast";
import { deleteAllDataFailedToast } from "@/lib/hooks/toastCatalog";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useDeleteDeviceData } from "@/modules/chat/hooks/useDeviceStorage";
import { eraseAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useSignOut } from "@/modules/auth/hooks/useAuth";

export interface UseRevokeAiConsentResult {
  isConfirmOpen: boolean;
  openConfirm: () => void;
  closeConfirm: () => void;
  // Dismiss the dialog, then wipe chats and memory + sign out + clear consent.
  confirmRevoke: () => void;
}

// The account's picture, and the photos that older builds let expo-image keep.
async function clearPictureCache(): Promise<void> {
  if (!(await Image.clearDiskCache())) throw new Error("useRevokeAiConsent: the picture cache could not be emptied");
}

// With every chat gone, the next account is the first one again and needs no question. One that Ollama still holds
// stays on record: the new chats are its own, and a change of account has to be asked about.
function keepOnlyOllamasAccount(): void {
  const { cloudBackend, setLastAccountId } = useOllamaPrefsStore.getState();
  setLastAccountId(cloudBackend === "ollama" ? (useOllamaStore.getState().user?.id ?? null) : null);
}

export function useRevokeAiConsent(): UseRevokeAiConsentResult {
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const { memory, chats } = useDb();
  const { clearDeviceData } = useDeleteDeviceData();
  const { signOut } = useSignOut();
  const { eraseOwnSignIn } = useAuthContext();
  const isOllama = useIsOllamaBackend();
  const revokeAiConsent = useSettingsStore((s) => s.revokeAiConsent);
  const toast = useToast();
  // clearDeviceData/signOut (react-query mutations) + toast get a fresh identity each render. Behind refs so
  // `confirmRevoke` stays stable and the dialog props stay stable.
  const clearDeviceDataRef = useRef(clearDeviceData);
  const signOutRef = useRef(signOut);
  const eraseOwnSignInRef = useRef(eraseOwnSignIn);
  const isOllamaRef = useRef(isOllama);
  const revokeAiConsentRef = useRef(revokeAiConsent);
  const toastRef = useRef(toast);
  clearDeviceDataRef.current = clearDeviceData;
  signOutRef.current = signOut;
  eraseOwnSignInRef.current = eraseOwnSignIn;
  isOllamaRef.current = isOllama;
  revokeAiConsentRef.current = revokeAiConsent;
  toastRef.current = toast;
  const retryRef = useRef<() => void>(() => undefined);
  const openConfirm = useCallback((): void => {
    setIsConfirmOpen(true);
  }, []);
  const closeConfirm = useCallback((): void => {
    setIsConfirmOpen(false);
  }, []);
  // Wipe, then sign out, then clear consent — a failed reset surfaces a toast instead of
  // silently leaving data behind while the consent gate implies the reset succeeded.
  const confirmRevoke = useCallback((): void => {
    setIsConfirmOpen(false);
    void (async (): Promise<void> => {
      const settings = useSettingsStore.getState();
      try {
        // A failure here ends it: still signed in, on the page that holds the button, the person can try again.
        await runEveryStep([
          // Facts first, so the VACUUM at the end of the chat wipe also reclaims the pages they sat on.
          () => memory.clearAllDevice(),
          () => clearDeviceDataRef.current(),
          eraseAttachmentFiles,
          clearPictureCache,
          () => settings.setDeepDiveInstruction(null),
          () => settings.setWebSearchInstruction(null),
          // Last, because a removed preference stays in the file until this.
          scrubRemovedPreferences,
        ]);
        // Ollama's account is of every app that uses it, so only a sign-in of Quock's own, left from before, goes.
        await (isOllamaRef.current ? eraseOwnSignInRef.current() : signOutRef.current());
        if (isMac()) keepOnlyOllamasAccount();
        // Again after sign-out: a reply still streaming may have saved a fact meanwhile, the page has drawn the account's
        // picture, and the stored account has only just left the preferences.
        await runEveryStep([
          () => memory.clearAllDevice(),
          clearPictureCache,
          () => chats.reclaimSpace(),
          scrubRemovedPreferences,
        ]);
      } catch (err) {
        console.warn("useRevokeAiConsent: revoke reset failed", err);
        toastRef.current(deleteAllDataFailedToast((): void => retryRef.current()));
        return;
      }
      revokeAiConsentRef.current();
    })();
  }, [memory, chats]);
  retryRef.current = confirmRevoke;
  return useMemo<UseRevokeAiConsentResult>(
    () => ({ isConfirmOpen, openConfirm, closeConfirm, confirmRevoke }),
    [isConfirmOpen, openConfirm, closeConfirm, confirmRevoke],
  );
}
