// Consent asked where it is needed: the first cloud model, or the first web search from a model on this Mac.

import { create } from "zustand";
import { isMac } from "@/lib/device/idiom";
import { type AskingWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";

interface MacConsentState {
  isAsking: boolean;
}

export const useMacConsentStore = create<MacConsentState>(() => ({ isAsking: false }));

let settle: ((isAgreed: boolean) => void) | null = null;

// True once the person has agreed, at once if they had already. Needs `MacAccountQuestions` in the window to be answered.
export function askMacConsent(window: AskingWindow = "main"): Promise<boolean> {
  if (!isMac() || hasCurrentAiConsent(useSettingsStore.getState())) return Promise.resolve(true);
  // Before the first run is over, its own page asks.
  if (!useSettingsStore.getState().isOnDeviceOnly) return Promise.resolve(false);
  settle?.(false);
  useMacWindowStore.getState().setAskedIn(window);
  useMacConsentStore.setState({ isAsking: true });
  return new Promise((resolve) => {
    settle = resolve;
  });
}

export function answerMacConsent(isAgreed: boolean): void {
  useMacConsentStore.setState({ isAsking: false });
  settle?.(isAgreed);
  settle = null;
}
