import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useRef, useState } from "react";
import { timingsNamed } from "@/lib/design/tokens";
import { copyFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";

// Copies a text and says so for a moment, where the control that did it can turn into a check.
export function useCopied(text: string): { isCopied: boolean; copy: () => void } {
  const toast = useToast();
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => (): void => clearTimeout(timer.current), []);
  // Annotated because Try Again hands the toast this same callback.
  const copy: () => void = useCallback((): void => {
    Clipboard.setStringAsync(text)
      .then(() => {
        setIsCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsCopied(false), timingsNamed.copyFeedback);
      })
      .catch((err: unknown) => {
        console.warn("useCopied: clipboard write failed", err);
        toast(copyFailedToast(copy));
      });
  }, [text, toast]);
  return { isCopied, copy };
}
