import { useCallback } from "react";
import { macAlert } from "@/lib/mac/macAlert";
import { useMacWindowName } from "@/lib/mac/MacWindowName";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useSignIn } from "@/modules/auth/hooks/useAuth";
import { signInPastSwitch } from "@/modules/auth/lib/cloudSwitch";
import { signInErrorMessage } from "@/modules/auth/lib/signInError";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";

// Sign In… wherever the Mac offers it: the consent first if it is missing, then the browser. A failure is an alert, as
// every window can show one. True once an account is signed in.
export function useSignInFromMac(): () => Promise<boolean> {
  const { signIn } = useSignIn();
  const window = useMacWindowName() === "models" ? "models" : "main";
  return useCallback(async (): Promise<boolean> => {
    try {
      useMacWindowStore.getState().setAskedIn(window);
      // The consent sheet signs in itself when it has to, so a second sign-in would open the browser again.
      return await (hasCurrentAiConsent(useSettingsStore.getState()) ? signInPastSwitch(signIn) : askMacConsent(window));
    } catch (err) {
      console.warn("useSignInFromMac: sign-in failed", err);
      const message = signInErrorMessage(err instanceof Error ? err : new Error(String(err)));
      macAlert("Sign In", message, undefined, undefined, { window: useMacWindowStore.getState().askedIn });
      return false;
    }
  }, [signIn, window]);
}
