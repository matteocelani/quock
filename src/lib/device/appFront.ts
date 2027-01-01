// Whether the person is in Quock, and when they come back to it. The Mac's system keeps an app active behind others and
// without a window, so there the Mac's own front app is asked; iOS and Android answer with the app's state.

import { AppState } from "react-native";
import { isMac } from "@/lib/device/idiom";
import { macShell, onMacShell } from "@/lib/mac/macShell";
import { isMainWindowOpen, useMacWindowStore } from "@/lib/stores/macWindow.store";

// A reply that finishes now would not be seen; Settings alone shows none.
export function isAppAway(): boolean {
  if (!isMac()) return AppState.currentState === "background";
  return !macShell.isFront() || !isMainWindowOpen(useMacWindowStore.getState());
}

export function onAppReturn(listener: () => void): () => void {
  if (isMac()) {
    return onMacShell("onFront", ({ isFront }) => {
      if (isFront) listener();
    });
  }
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") listener();
  });
  return (): void => subscription.remove();
}
