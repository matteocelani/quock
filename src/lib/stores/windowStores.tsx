// Each window mounts one provider, which makes its stores once.

import React, { useState } from "react";
import { WindowStoresContext, type WindowStores } from "@/lib/contexts/WindowStoresContext";
import { createOverlayStore } from "@/lib/stores/overlay.store";
import { createShellStore } from "@/lib/stores/shell.store";

export function createWindowStores(): WindowStores {
  return { shell: createShellStore(), overlay: createOverlayStore() };
}

interface WindowStoresProviderProps {
  children: React.ReactNode;
}

export function WindowStoresProvider({ children }: WindowStoresProviderProps): React.ReactElement {
  const [stores] = useState<WindowStores>(createWindowStores);
  return <WindowStoresContext.Provider value={stores}>{children}</WindowStoresContext.Provider>;
}
