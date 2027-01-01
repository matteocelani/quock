// The system's text scale alone, for the many that a window being resized must not render again.

import { useSyncExternalStore } from "react";
import { Dimensions } from "react-native";

function subscribe(onChange: () => void): () => void {
  const subscription = Dimensions.addEventListener("change", onChange);
  return (): void => subscription.remove();
}

export function useFontScale(): number {
  return useSyncExternalStore(subscribe, () => Dimensions.get("window").fontScale);
}
