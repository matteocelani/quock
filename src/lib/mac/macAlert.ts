// A system alert over the window in front, which it has to itself: that window's toolbar and the menus wait for its answer,
// as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { macShell } from "@/lib/mac/macShell";
import { useMacWindowStore, type AppWindow } from "@/lib/stores/macWindow.store";

const OK: readonly AlertButton[] = [{ text: "OK" }];

// The alert goes with the window it came up in, unanswered, and with none open it never shows: neither may leave the
// toolbar and the menus waiting.
function holdWindow(window: AppWindow): () => void {
  const letGo = useMacWindowStore.getState().holdSheet(window);
  let isHeld = true;
  const release = (): void => {
    if (!isHeld) return;
    isHeld = false;
    stop();
    letGo();
  };
  const stop = useMacWindowStore.subscribe((s) => {
    if (!s.openWindows.includes(window)) release();
  });
  return release;
}

export function macAlert(title: string, message?: string, buttons: readonly AlertButton[] = OK): void {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  const window = openWindows.find((open) => open === frontWindow) ?? openWindows[0];
  const release = window === undefined ? (): void => undefined : holdWindow(window);
  const answer = (button: AlertButton | undefined): void => {
    release();
    button?.onPress?.();
  };
  // React Native puts its alert over any window on screen, which with two open can be the other one.
  const shown = window === undefined ? null : macShell.alert({ title, message, buttons }, window);
  if (shown === null) {
    Alert.alert(title, message, buttons.map((button) => ({ ...button, onPress: (): void => answer(button) })));
    return;
  }
  shown
    .then((index) => answer(buttons[index]))
    .catch((err: unknown) => {
      release();
      console.warn("macAlert: the alert or its answer failed", err);
    });
}
