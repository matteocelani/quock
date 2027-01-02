// How the Settings route is presented: over the window on regular width, so the chat stays in sight behind its card, and
// pushed on compact. react-native-screens remounts a screen whose presentation changes, so the choice holds while it is open.

import { createContext, useContext, useState } from "react";
import { useDevice } from "@/lib/device/DeviceProvider";

const FormSheetRouteContext = createContext<boolean | null>(null);
export const FormSheetRouteProvider = FormSheetRouteContext.Provider;

// Whether the route is (or, while closed, would be) presented over the window.
export function useIsFormSheetRoute(): boolean {
  const isPresented = useContext(FormSheetRouteContext);
  if (isPresented === null) throw new Error("useIsFormSheetRoute must be used inside <FormSheetRouteProvider>");
  return isPresented;
}

export function useHeldFormSheetRoute(isOpen: boolean): boolean {
  const isRegular = useDevice().formSheet !== null;
  // A window that opens straight on the route has nothing under it, so there it is a plain page.
  const [isPresented, setIsPresented] = useState<boolean>(!isOpen && isRegular);
  if (!isOpen && isPresented !== isRegular) setIsPresented(isRegular);
  return isPresented;
}
