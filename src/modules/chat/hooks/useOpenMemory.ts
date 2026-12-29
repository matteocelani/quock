// Opens the Memory page straight from a chat, so Back returns to the chat.

import { useRouter } from "expo-router";
import { useCallback } from "react";

export function useOpenMemory(): () => void {
  const router = useRouter();
  return useCallback((): void => {
    // Told apart by page: by route name alone the Settings page drawn ahead would open under it, and take Back.
    router.push("/settings/memory", { dangerouslySingular: (_name, params) => String(params.screen) });
  }, [router]);
}
