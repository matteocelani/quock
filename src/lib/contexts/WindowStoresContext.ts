// One set of UI stores per window: a second iPad or Mac window gets its own sidebar and its own open overlay.

import { createContext, useContext } from "react";
import type { OverlayStore } from "@/lib/stores/overlay.store";
import type { ShellStore } from "@/lib/stores/shell.store";

export interface WindowStores {
  shell: ShellStore;
  overlay: OverlayStore;
}

export const WindowStoresContext = createContext<WindowStores | null>(null);

export function useWindowStores(): WindowStores {
  const stores = useContext(WindowStoresContext);
  if (stores === null) throw new Error("useWindowStores must be used inside <WindowStoresProvider>");
  return stores;
}
