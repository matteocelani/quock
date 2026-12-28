// The keyboard on screen, for layout that follows it at rest. keyboard-controller says a move is over only when its own
// tracking view moved too, so a move it announced and never closed is taken as done here.

import { useSyncExternalStore } from "react";
import { KeyboardController, KeyboardEvents, type KeyboardEventData } from "react-native-keyboard-controller";

// Past the announced duration, how long the closing event may still take before it counts as lost.
export const LOST_SETTLE_GRACE_MS = 150;

export interface SettledKeyboard {
  isVisible: boolean;
  // 0 while the keyboard is down.
  height: number;
}

const settledAt = (height: number): SettledKeyboard => ({ isVisible: height > 0, height });

const listeners = new Set<() => void>();
let settled: SettledKeyboard = settledAt(KeyboardController.isVisible() ? KeyboardController.state().height : 0);
let lostTimer: ReturnType<typeof setTimeout> | undefined;

function settle(height: number): void {
  clearTimeout(lostTimer);
  if (height === settled.height) return;
  settled = settledAt(height);
  listeners.forEach((listener) => listener());
}

function awaitSettle({ height, duration }: KeyboardEventData): void {
  clearTimeout(lostTimer);
  lostTimer = setTimeout(() => settle(height), duration + LOST_SETTLE_GRACE_MS);
}

// Held for the app's life, as the library holds its own.
KeyboardEvents.addListener("keyboardWillShow", awaitSettle);
KeyboardEvents.addListener("keyboardWillHide", awaitSettle);
KeyboardEvents.addListener("keyboardDidShow", (e) => settle(e.height));
KeyboardEvents.addListener("keyboardDidHide", () => settle(0));

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

export function useSettledKeyboard<Value>(select: (keyboard: SettledKeyboard) => Value): Value {
  return useSyncExternalStore(subscribe, () => select(settled));
}
