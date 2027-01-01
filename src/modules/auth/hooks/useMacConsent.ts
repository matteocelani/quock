import React from "react";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useAuth, useSignIn } from "@/modules/auth/hooks/useAuth";
import { signInPastSwitch } from "@/modules/auth/lib/cloudSwitch";
import { needsSignIn } from "@/modules/auth/lib/macConsent";
import { cancelOllamaSignIn } from "@/modules/auth/lib/ollamaAccount";
import { signInErrorMessage } from "@/modules/auth/lib/signInError";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

export interface MacConsent {
  isSignInNeeded: boolean;
  isSigningIn: boolean;
  errorMessage: string | null;
  isMemoryOn: boolean;
  setMemoryOn: (isOn: boolean) => void;
  // False when the sign-in was given up or failed: nothing is recorded then, and the question stays open.
  agree: () => Promise<boolean>;
  // Everything stays on this Mac. Only the first run asks for it; a sheet that is closed changes nothing.
  declineCloud: () => void;
  // Back to how it opens, for a sheet that is shown again.
  reset: () => void;
}

// Memory is a choice made here, so it starts off for someone who was never asked.
function storedMemory(): boolean {
  const { aiConsentAcceptedAt, isOnDeviceOnly, isMemoryEnabled } = useSettingsStore.getState();
  return (aiConsentAcceptedAt !== null || isOnDeviceOnly) && isMemoryEnabled;
}

export function useMacConsent(): MacConsent {
  const { isAuthenticated } = useAuth();
  const { signIn } = useSignIn();
  const { status } = useOllamaConnection();
  const storedBackend = useOllamaPrefsStore((s) => s.cloudBackend);
  const isDirect = useOllamaSignInStore((s) => s.isDirect);
  const backend = isDirect ? "direct" : storedBackend;
  const [isMemoryOn, setMemoryOn] = React.useState<boolean>(storedMemory);
  const [isSigningIn, setIsSigningIn] = React.useState<boolean>(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  // Moves when the question closes, so a sign-in that ends later cannot agree for the person.
  const askedRef = React.useRef<number>(0);
  // The account of an Ollama that is gone is not one Quock's own sign-in has.
  const isSignInNeeded = needsSignIn({ isSignedIn: isAuthenticated && !isDirect, backend, ollama: status });
  const agree = React.useCallback(async (): Promise<boolean> => {
    if (isSigningIn) return false;
    setErrorMessage(null);
    if (isSignInNeeded) {
      const asked = askedRef.current;
      setIsSigningIn(true);
      try {
        if (!(await signInPastSwitch(signIn)) || asked !== askedRef.current) return false;
      } catch (err) {
        if (asked === askedRef.current) {
          setErrorMessage(signInErrorMessage(err instanceof Error ? err : new Error(String(err))));
        }
        return false;
      } finally {
        if (asked === askedRef.current) setIsSigningIn(false);
      }
    }
    const settings = useSettingsStore.getState();
    settings.setMemoryEnabled(isMemoryOn);
    settings.acceptAiConsent();
    return true;
  }, [isMemoryOn, isSignInNeeded, isSigningIn, signIn]);
  const declineCloud = React.useCallback((): void => {
    const settings = useSettingsStore.getState();
    settings.setMemoryEnabled(isMemoryOn);
    settings.setOnDeviceOnly(true);
  }, [isMemoryOn]);
  const reset = React.useCallback((): void => {
    askedRef.current += 1;
    cancelOllamaSignIn();
    setIsSigningIn(false);
    setErrorMessage(null);
    setMemoryOn(storedMemory());
  }, []);
  return { isSignInNeeded, isSigningIn, errorMessage, isMemoryOn, setMemoryOn, agree, declineCloud, reset };
}
