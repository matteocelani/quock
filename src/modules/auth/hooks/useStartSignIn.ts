// Sign in later, from anywhere (the Cloud tab of the model picker, Settings): Consent opens again and its button runs the sign-in. Callers close their own sheet first.

import { useRouter } from "expo-router";
import React from "react";
import { CONSENT_STEP } from "@/modules/auth/lib/authRoute";

export function useStartSignIn(): () => void {
  const router = useRouter();
  return React.useCallback((): void => {
    router.replace({ pathname: "/login", params: { step: CONSENT_STEP } });
  }, [router]);
}
