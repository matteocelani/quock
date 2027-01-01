import { useCallback } from "react";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

// For someone whose Ollama is gone: Quock's own sign-in to Ollama Cloud. Given up, everything is as it was.
export function useSignInDirectly(): () => void {
  const signIn = useSignInFromMac();
  return useCallback((): void => {
    const { isDirect, setDirect } = useOllamaSignInStore.getState();
    // Clicked again while the consent or the browser still waits for an answer.
    if (isDirect) return;
    setDirect(true);
    void signIn().finally(() => setDirect(false));
  }, [signIn]);
}
