// Sign in later, from anywhere (the Cloud tab of the model picker, Settings): Consent opens again and its button runs the sign-in. Callers close their own sheet first.

import { useRouter } from "expo-router";
import React from "react";
import { useUIStore } from "@/lib/stores/ui.store";

export function useStartSignIn(): () => void {
  const router = useRouter();
  const startOnboarding = useUIStore((s) => s.startOnboarding);
  return React.useCallback((): void => {
    startOnboarding();
    router.replace("/login");
  }, [router, startOnboarding]);
}
