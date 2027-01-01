// A system alert that has the window to itself: the toolbar and the menus wait for its answer, as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

const OK: readonly AlertButton[] = [{ text: "OK" }];

// The alert goes with the window it came up in, unanswered, and with none open it never shows: neither may leave the
// toolbar and the menus waiting.
function holdWindow(): () => void {
  const { frontWindow, openWindows, holdSheet } = useMacWindowStore.getState();
  const window = openWindows.find((open) => open === frontWindow) ?? openWindows[0];
  if (window === undefined) return () => undefined;
  const letGo = holdSheet();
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
  const release = holdWindow();
  Alert.alert(
    title,
    message,
    buttons.map((button) => ({
      ...button,
      onPress: (): void => {
        release();
        button.onPress?.();
      },
    })),
  );
}
