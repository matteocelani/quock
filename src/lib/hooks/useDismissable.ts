// The two ways a key closes the newest overlay: Android's back, and Esc on a hardware keyboard through dismissNewest.

import { createContext, useContext, useEffect, useRef } from "react";
import { BackHandler } from "react-native";

// Open overlays, newest last.
let open: readonly { dismiss: () => void }[] = [];

// Told how many overlays are open below it: a frame that draws a page's alerts has to hold back its own swipe.
export const OpenOverlaysContext = createContext<((change: 1 | -1) => void) | null>(null);

export function useDismissable(isOpen: boolean, onDismiss: () => void): void {
  // Read when the key lands, so a new callback does not move the overlay above a newer one.
  const onDismissRef = useRef<() => void>(onDismiss);
  onDismissRef.current = onDismiss;
  const count = useContext(OpenOverlaysContext);
  useEffect(() => {
    if (!isOpen) return;
    const entry = { dismiss: (): void => onDismissRef.current() };
    open = [...open, entry];
    count?.(1);
    const subscription = BackHandler.addEventListener("hardwareBackPress", (): boolean => {
      entry.dismiss();
      return true;
    });
    return () => {
      subscription.remove();
      count?.(-1);
      open = open.filter((other) => other !== entry);
    };
  }, [isOpen, count]);
}

// False when nothing was open, so the caller can close what is under them.
export function dismissNewest(): boolean {
  const entry = open[open.length - 1];
  entry?.dismiss();
  return entry !== undefined;
}
