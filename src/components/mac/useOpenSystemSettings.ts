import { useCallback } from "react";
import { Linking } from "react-native";
import { systemSettingsFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";

// A pane of the Mac's System Settings, by its `x-apple.systempreferences:` address.
export function useOpenSystemSettings(): (pane: string) => void {
  const toast = useToast();
  return useCallback(
    (pane: string): void => {
      Linking.openURL(pane).catch((err: unknown) => {
        console.warn("useOpenSystemSettings: could not open", pane, err);
        toast(systemSettingsFailedToast());
      });
    },
    [toast],
  );
}
