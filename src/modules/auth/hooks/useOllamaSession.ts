import React from "react";
import { AppState } from "react-native";
import type { User } from "@/gotypes";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import type { AuthStatus } from "@/modules/auth/context/AuthContext";
import { refreshOllamaAccount } from "@/modules/auth/lib/ollamaAccount";

export interface OllamaSession {
  user: User | null;
  status: AuthStatus;
}

// Who the app is signed in as while Ollama answers, or null where Quock's own sign-in does. For AuthProvider.
export function useOllamaSession(): OllamaSession | null {
  const isOllama = useIsOllamaBackend();
  const user = useOllamaStore((s) => s.user);
  const phase = useOllamaStore((s) => s.phase);
  const accountStatus = useOllamaStore((s) => s.accountStatus);
  const shouldAsk = useOllamaStore((s) => s.needsAccountCheck && s.phase === "running");
  React.useEffect(() => {
    if (isOllama && shouldAsk) void refreshOllamaAccount();
  }, [isOllama, shouldAsk]);
  // Another app can sign Ollama out or into another account, and Ollama tells nobody: asked when the person comes back.
  React.useEffect(() => {
    if (!isOllama) return undefined;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") useOllamaStore.getState().requestAccountCheck();
    });
    return (): void => subscription.remove();
  }, [isOllama]);
  // An Ollama that is not running has nobody to name, and waiting for it would hold the whole app.
  const isWaiting = accountStatus === "unknown" && (phase === "unknown" || phase === "running");
  return React.useMemo<OllamaSession | null>(() => {
    if (!isOllama) return null;
    return { user, status: isWaiting ? "checking" : user === null ? "unauthenticated" : "authenticated" };
  }, [isOllama, isWaiting, user]);
}
