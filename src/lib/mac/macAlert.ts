// A system alert over the window in front, which it has to itself: that window's toolbar and the menus wait for its answer,
// as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { macShell } from "@/lib/mac/macShell";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";

const OK: readonly AlertButton[] = [{ text: "OK" }];

// The alert goes with the window it came up in, unanswered: that must not leave the toolbar and the menus waiting.
// Returns what takes the answer, once.
function holdWindow(window: AppWindow, onUnanswered?: () => void): (button: AlertButton | undefined) => void {
  const letGo = useMacWindowStore.getState().holdSheet(window);
  let isHeld = true;
  const release = (): void => {
    if (!isHeld) return;
    isHeld = false;
    stop();
    letGo();
  };
  const settle = (button: AlertButton | undefined): void => {
    const isFirst = isHeld;
    release();
    if (button !== undefined) button.onPress?.();
    else if (isFirst) onUnanswered?.();
  };
  const stop = useMacWindowStore.subscribe((s) => {
    if (!s.openWindows.includes(window)) settle(undefined);
  });
  return settle;
}

// `onUnanswered` is for an alert that someone waits on: it ran out of a window before any button was pressed.
// `target` is for one that belongs to a window just asked for, which comes to the front later than this runs.
export function macAlert(
  title: string,
  message?: string,
  buttons: readonly AlertButton[] = OK,
  onUnanswered?: () => void,
  target?: AppWindow,
): void {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  const window = openWindows.find((open) => open === (target ?? frontWindow)) ?? (target === undefined ? openWindows[0] : undefined);
  if (window === undefined) {
    // With no window to sit in it would never be seen, so it waits for one.
    const stop = useMacWindowStore.subscribe((s) => {
      if (target === undefined ? s.openWindows.length === 0 : !s.openWindows.includes(target)) return;
      stop();
      macAlert(title, message, buttons, onUnanswered, target);
    });
    return;
  }
  const settle = holdWindow(window, onUnanswered);
  // React Native puts its alert over any window on screen, which with two open can be the other one.
  const shown = macShell.alert({ title, message, buttons }, window);
  if (shown === null) {
    Alert.alert(title, message, buttons.map((button) => ({ ...button, onPress: (): void => settle(button) })));
    return;
  }
  shown
    .then((index) => settle(buttons[index]))
    .catch((err: unknown) => {
      settle(undefined);
      console.warn("macAlert: the alert failed", err);
    });
}
