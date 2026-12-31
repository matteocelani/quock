// The two ways a key closes the newest overlay: Android's back, and Esc on a hardware keyboard through dismissNewest.

import { useEffect, useRef } from "react";
import { BackHandler } from "react-native";

// Open overlays, newest last.
const open: { dismiss: () => void }[] = [];

export function useDismissable(isOpen: boolean, onDismiss: () => void): void {
  // Read when the key lands, so a new callback does not move the overlay above a newer one.
  const onDismissRef = useRef<() => void>(onDismiss);
  onDismissRef.current = onDismiss;
  useEffect(() => {
    if (!isOpen) return;
    const entry = { dismiss: (): void => onDismissRef.current() };
    open.push(entry);
    const subscription = BackHandler.addEventListener("hardwareBackPress", (): boolean => {
      entry.dismiss();
      return true;
    });
    return () => {
      subscription.remove();
      open.splice(open.indexOf(entry), 1);
    };
  }, [isOpen]);
}

// False when nothing was open, so the caller can close what is under them.
export function dismissNewest(): boolean {
  const entry = open[open.length - 1];
  entry?.dismiss();
  return entry !== undefined;
}
