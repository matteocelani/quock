import React from "react";
import { Linking } from "react-native";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";

// Opens a page in the person's own browser, which is where a download from it belongs.
export function useOpenPage(): (url: string) => void {
  const toast = useToast();
  return React.useCallback(
    (url): void => {
      Linking.openURL(url).catch((err: unknown) => {
        console.warn("useOpenPage: could not open", url, err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
}
