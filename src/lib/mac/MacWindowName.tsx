// Which of the Mac's windows a part of the page is drawn in, so that what it opens opens there. The main one where nothing says.

import React from "react";
import type { AppWindow } from "@/lib/stores/macWindow.store";

const MacWindowNameContext = React.createContext<AppWindow>("main");

export const MacWindowNameProvider = MacWindowNameContext.Provider;

export function useMacWindowName(): AppWindow {
  return React.useContext(MacWindowNameContext);
}
