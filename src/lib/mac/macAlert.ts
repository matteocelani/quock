// A system alert that has the window to itself: the toolbar and the menus wait for its answer, as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";

const OK: readonly AlertButton[] = [{ text: "OK" }];

// The alert goes with the window it came up in, unanswered: that must not leave the toolbar and the menus waiting.
function holdWindow(window: AppWindow, onGone: () => void): () => void {
  const letGo = useMacWindowStore.getState().holdSheet();
  let isHeld = true;
  const release = (): void => {
    if (!isHeld) return;
    isHeld = false;
    stop();
    letGo();
  };
  const stop = useMacWindowStore.subscribe((s) => {
    if (s.openWindows.includes(window)) return;
    release();
    onGone();
  });
  return release;
}

// `onUnanswered` is for an alert that someone waits on: it ran out of a window before any button was pressed.
export function macAlert(
  title: string,
  message?: string,
  buttons: readonly AlertButton[] = OK,
  onUnanswered?: () => void,
): void {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  const window = openWindows.find((open) => open === frontWindow) ?? openWindows[0];
  if (window === undefined) {
    // With no window to sit in it would never be seen, so it waits for one.
    const stop = useMacWindowStore.subscribe((s) => {
      if (s.openWindows.length === 0) return;
      stop();
      macAlert(title, message, buttons, onUnanswered);
    });
    return;
  }
  const release = holdWindow(window, () => onUnanswered?.());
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
