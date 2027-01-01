// "Set Up…" on the Mac: the first page again, which says what can answer here and how to change that.

import { useRouter } from "expo-router";
import React from "react";
import { SETUP_STEP } from "@/modules/auth/lib/authRoute";

export function useStartSetup(): () => void {
  const router = useRouter();
  return React.useCallback((): void => {
    router.replace({ pathname: "/login", params: { step: SETUP_STEP } });
  }, [router]);
}
