// Each window mounts one provider, which makes its stores once.

import React, { useState } from "react";
import { WindowStoresContext, type WindowStores } from "@/lib/contexts/WindowStoresContext";
import { createOverlayStore } from "@/lib/stores/overlay.store";
import { createShellStore } from "@/lib/stores/shell.store";

export function createWindowStores(): WindowStores {
  return { shell: createShellStore(), overlay: createOverlayStore() };
}

export function WindowStoresProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [stores] = useState<WindowStores>(createWindowStores);
  return <WindowStoresContext.Provider value={stores}>{children}</WindowStoresContext.Provider>;
}
