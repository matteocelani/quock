import React from "react";
import { Linking } from "react-native";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";

// A page in the person's own browser.
export function useOpenLink(): (url: string) => void {
  const toast = useToast();
  return React.useCallback(
    (url: string): void => {
      Linking.openURL(url).catch((err: unknown) => {
        console.warn("[onboarding] could not open", url, err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
}
