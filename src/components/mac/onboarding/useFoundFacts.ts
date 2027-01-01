import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useOllamaAccount } from "@/modules/auth/hooks/useOllamaAccount";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";
import type { FoundFacts } from "@/components/mac/onboarding/findings";

// What can answer on this Mac right now. It changes by itself while the page is open.
export function useFoundFacts(): FoundFacts {
  const { status, canOpen, isCloudOff } = useOllamaConnection();
  const isAppKnown = useOllamaStore((s) => s.isAppInstalled !== null);
  const { data: models } = useListOllamaModels();
  const { status: authStatus, user } = useAuth();
  const { status: accountStatus, otherUser } = useOllamaAccount();
  const apple = useAppleIntelligence();
  const isCloudThroughOllama = useOllamaPrefsStore((s) => s.cloudBackend === "ollama");
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isRunning = status === "running";
  const person = user ?? otherUser;
  const account =
    person !== null
      ? "signedIn"
      : isRunning && accountStatus === "unavailable"
        ? "unavailable"
        : authStatus === "checking"
          ? "checking"
          : "signedOut";
  return {
    // "Isn't installed" is said only after the system was asked for the app.
    ollama: status === "notInstalled" && !isAppKnown ? "checking" : status,
    canOpen,
    modelCount: isRunning ? (models?.length ?? null) : null,
    isCloudOff: isRunning && isCloudOff,
    // Before the consent the page's own button leads to the sign-in.
    canSignInDirectly: hasConsent && status === "notRunning" && isAppKnown && !canOpen,
    account,
    accountLabel: person?.email || person?.name || null,
    isCloudThroughOllama,
    apple,
  };
}
