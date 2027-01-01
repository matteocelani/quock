// Stop Sharing: sign out, drop the cloud consent and keep Quock running on on-device models only. Chats stay on the phone.

import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useToast } from "@/lib/hooks/useToast";
import { stopSharingFailedToast } from "@/lib/hooks/toastCatalog";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useSignOut } from "@/modules/auth/hooks/useAuth";

export function useStopSharing(): () => void {
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useSignOut();
  const revokeAiConsent = useSettingsStore((s) => s.revokeAiConsent);
  const setOnDeviceOnly = useSettingsStore((s) => s.setOnDeviceOnly);
  const isOllama = useIsOllamaBackend();
  return useCallback((): void => {
    // Signing out comes first: while an account is signed in, the route guard clears the on-device choice.
    const run = (): void => {
      // The account belongs to Ollama and to every app that uses it, so withdrawing consent must not end it.
      (isOllama ? Promise.resolve() : signOut())
        .then(() => {
          revokeAiConsent();
          setOnDeviceOnly(true);
          router.dismissAll();
        })
        .catch((err: unknown) => {
          console.warn("useStopSharing: sign-out failed", err);
          toast(stopSharingFailedToast(run));
        });
    };
    run();
  }, [isOllama, revokeAiConsent, router, setOnDeviceOnly, signOut, toast]);
}
