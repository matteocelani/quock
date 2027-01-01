// Whether a message may leave this Mac. Off the Mac nothing here applies, and the sign-in alone decides as before.

import { OllamaError } from "@/lib/api/errors";
import { isMac } from "@/lib/device/idiom";
import { type OllamaState, useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";

export type CloudBlock = "noConsent" | "cloudOff" | "signedOut" | "accountChanged";

interface CloudFacts {
  hasConsent: boolean;
  isOllamaBackend: boolean;
  isSwitchedOff: boolean;
  accountStatus: string;
}

function blockFrom({ hasConsent, isOllamaBackend, isSwitchedOff, accountStatus }: CloudFacts): CloudBlock | null {
  if (!hasConsent) return "noConsent";
  // Before the backend: Quock's own sign-in must not be a way around the switch the person set in Ollama.
  if (isSwitchedOff) return "cloudOff";
  if (!isOllamaBackend) return null;
  if (accountStatus === "differs") return "accountChanged";
  return accountStatus === "signedOut" ? "signedOut" : null;
}

// The switch outlives the Ollama it was set in. With that one removed, or from a command line and not running, nobody
// can be asked about it but the person.
export function isSwitchUnanswered(): boolean {
  return useOllamaPrefsStore.getState().isCloudOff && isGone(useOllamaStore.getState());
}

export function useIsSwitchUnanswered(): boolean {
  const isOllamaGone = useOllamaStore(isGone);
  return useOllamaPrefsStore((s) => s.isCloudOff) && isOllamaGone;
}

function isGone({ phase, isAppInstalled }: Pick<OllamaState, "phase" | "isAppInstalled">): boolean {
  return phase === "stopped" && isAppInstalled === false;
}

function readCloudBlock(): CloudBlock | null {
  const { cloudBackend, isCloudOff } = useOllamaPrefsStore.getState();
  return blockFrom({
    hasConsent: hasCurrentAiConsent(useSettingsStore.getState()),
    isOllamaBackend: cloudBackend === "ollama",
    isSwitchedOff: isCloudOff,
    accountStatus: useOllamaStore.getState().accountStatus,
  });
}

// The last check before anything is sent: the interface should have asked already. Signed out is left to the server,
// whose answer is newer than what is stored here.
export function assertCloudAllowed(): void {
  if (!isMac()) return;
  const block = readCloudBlock();
  if (block !== null && block !== "signedOut") throw new OllamaError(block);
}

// Why the Mac's cloud models and web search are closed, or null. Always null off the Mac.
export function useCloudBlock(): CloudBlock | null {
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isOllamaBackend = useOllamaPrefsStore((s) => s.cloudBackend === "ollama");
  const isSwitchedOff = useOllamaPrefsStore((s) => s.isCloudOff);
  const accountStatus = useOllamaStore((s) => s.accountStatus);
  return isMac() ? blockFrom({ hasConsent, isOllamaBackend, isSwitchedOff, accountStatus }) : null;
}
