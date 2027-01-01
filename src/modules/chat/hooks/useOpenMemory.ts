// Opens the Memory page straight from a chat, so Back returns to the chat; the Mac has it in the Settings window.

import { useRouter } from "expo-router";
import { useCallback } from "react";
import { isMac } from "@/lib/device/idiom";
import { openMacSettings } from "@/lib/mac/openMacSettings";

export function useOpenMemory(): () => void {
  const router = useRouter();
  return useCallback((): void => {
    if (isMac()) {
      openMacSettings("memory");
      return;
    }
    // Told apart by page: by route name alone the Settings page drawn ahead would open under it, and take Back.
    router.push("/settings/memory", { dangerouslySingular: (_name, params) => String(params.screen) });
  }, [router]);
}
