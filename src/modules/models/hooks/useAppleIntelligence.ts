// Whether this iPhone can chat on Apple Intelligence right now. It is the user's setting, not ours, so it is read again
// each time the app returns to the foreground (they may have just turned it on), and while iOS is still fetching it.

import { useEffect, useState } from "react";
import { AppState } from "react-native";
import {
  readAppleIntelligenceState,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";

const PREPARING_POLL_MS = 3000;

export function useAppleIntelligence(): AppleIntelligenceState {
  const [state, setState] = useState<AppleIntelligenceState>(
    readAppleIntelligenceState,
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") setState(readAppleIntelligenceState());
    });
    return (): void => subscription.remove();
  }, []);
  useEffect(() => {
    if (state !== "preparing") return;
    const timer = setInterval(
      () => setState(readAppleIntelligenceState()),
      PREPARING_POLL_MS,
    );
    return (): void => clearInterval(timer);
  }, [state]);
  return state;
}
