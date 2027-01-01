// A system alert over the window in front, which it has to itself: that window's toolbar and the menus wait for its answer,
// as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { MAC_WINDOW_OPEN_TIMEOUT_MS } from "@/lib/constants/magic-numbers";
import { macShell } from "@/lib/mac/macShell";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";

export interface MacAlertPlace {
  window: AppWindow;
  // Just asked for, and up only later than the alert: it is waited for, and no window in the end is no answer.
  isOpening?: boolean;
}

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

// With no window to sit in, an alert would never be seen.
function whenOpen(wanted: AppWindow | undefined, show: () => void, onMissing?: () => void): void {
  let limit: ReturnType<typeof setTimeout> | undefined;
  const stop = useMacWindowStore.subscribe((s) => {
    if (wanted === undefined ? s.openWindows.length === 0 : !s.openWindows.includes(wanted)) return;
    stop();
    clearTimeout(limit);
    show();
  });
  if (wanted === undefined) return;
  // The system tells nobody here that a window did not open.
  limit = setTimeout(() => {
    stop();
    onMissing?.();
  }, MAC_WINDOW_OPEN_TIMEOUT_MS);
}

// `onUnanswered` is for an alert that someone waits on: it ran out of a window before any button was pressed.
// `place` is the window it belongs to; closed and not on its way, the one in front takes it.
export function macAlert(
  title: string,
  message?: string,
  buttons: readonly AlertButton[] = OK,
  onUnanswered?: () => void,
  place?: MacAlertPlace,
): void {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  const isOpen = (wanted: AppWindow | "none"): boolean => openWindows.some((open) => open === wanted);
  const opening = place?.isOpening === true && !isOpen(place.window) ? place.window : undefined;
  const window = [place?.window, frontWindow, openWindows[0]].find((wanted) => wanted !== undefined && isOpen(wanted));
  if (opening !== undefined || window === undefined || window === "none") {
    whenOpen(opening, () => macAlert(title, message, buttons, onUnanswered, place), onUnanswered);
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
