import * as Clipboard from "expo-clipboard";
import React from "react";
import { useToast } from "@/lib/hooks/useToast";
import { nameCopyFailedToast } from "@/modules/models/lib/macModelToasts";

// The name Ollama itself goes by, ready for a terminal.
export function useCopyModelName(): (name: string) => void {
  const toast = useToast();
  return React.useCallback(
    (name): void => {
      const copy = (): void => {
        Clipboard.setStringAsync(name).catch((err: unknown) => {
          console.warn("useCopyModelName: could not copy", err);
          toast(nameCopyFailedToast(copy));
        });
      };
      copy();
    },
    [toast],
  );
}
