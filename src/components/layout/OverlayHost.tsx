// One per window: counts the overlays presented over it and draws the window's toasts, which step aside while a
// presented sheet paints its own, and span the drawer while it is open.

import React, { useCallback, useMemo, useState } from "react";
import { ToastViewport } from "@/components/layout/ToastViewport";

interface OverlayHostApi {
  // Returns the release; a presentation holds one while its window is up.
  present: () => () => void;
}

const OverlayHostContext = React.createContext<OverlayHostApi | null>(null);
const SheetPresentedContext = React.createContext<boolean>(false);

export interface OverlayHostProps {
  children: React.ReactNode;
  isDrawerOpen?: boolean;
}

export function OverlayHost({ children, isDrawerOpen = false }: OverlayHostProps): React.ReactElement {
  const [presentedCount, setPresentedCount] = useState<number>(0);
  const present = useCallback((): (() => void) => {
    setPresentedCount((count) => count + 1);
    return (): void => setPresentedCount((count) => Math.max(0, count - 1));
  }, []);
  const api = useMemo<OverlayHostApi>(() => ({ present }), [present]);
  const isSheetPresented = presentedCount > 0;
  return (
    <OverlayHostContext.Provider value={api}>
      <SheetPresentedContext.Provider value={isSheetPresented}>
        {children}
        <ToastViewport isSheetOpen={isSheetPresented} isDrawerOpen={isDrawerOpen} />
      </SheetPresentedContext.Provider>
    </OverlayHostContext.Provider>
  );
}

export function useOverlayHost(): OverlayHostApi {
  const api = React.useContext(OverlayHostContext);
  if (api === null) throw new Error("useOverlayHost must be used inside <OverlayHost>");
  return api;
}

// Whether a sheet with its own toasts is up over the window: the composer hands its keyboard back when it goes.
export function useIsSheetPresented(): boolean {
  return React.useContext(SheetPresentedContext);
}
