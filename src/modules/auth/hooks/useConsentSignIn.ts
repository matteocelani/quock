// Consent's button state: ready, "Opening sign-in…" (held at least 1.5s so it never flickers), or ready again with one error line.

import React from "react";
import { LOGIN_MIN_LOADING_MS } from "@/modules/auth/constants";
import { useSignIn } from "@/modules/auth/hooks/useAuth";
import { signInErrorMessage } from "@/modules/auth/lib/signInError";

export type ConsentSignInPhase = "ready" | "opening";

export interface UseConsentSignInResult {
  phase: ConsentSignInPhase;
  // Null unless the last attempt failed; cancelling the sheet never sets it.
  errorMessage: string | null;
  start: () => Promise<boolean>;
}

export function useConsentSignIn(): UseConsentSignInResult {
  const { signIn } = useSignIn();
  const [phase, setPhase] = React.useState<ConsentSignInPhase>("ready");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const isMountedRef = React.useRef(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const start = React.useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setPhase("opening");
    const startedAt = Date.now();
    let isSignedIn = false;
    let failure: string | null = null;
    try {
      isSignedIn = await signIn();
    } catch (err) {
      failure = signInErrorMessage(
        err instanceof Error ? err : new Error(String(err)),
      );
    }
    const remaining = LOGIN_MIN_LOADING_MS - (Date.now() - startedAt);
    if (remaining > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, remaining));
    }
    if (!isMountedRef.current) return isSignedIn;
    // A signed-in result keeps the button busy: the route guard is already carrying the person to Home.
    if (!isSignedIn) setPhase("ready");
    setErrorMessage(failure);
    return isSignedIn;
  }, [signIn]);
  return React.useMemo<UseConsentSignInResult>(
    () => ({ phase, errorMessage, start }),
    [phase, errorMessage, start],
  );
}
