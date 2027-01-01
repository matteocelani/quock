// One per window: counts the overlays presented over it and draws the window's toasts, handed in by the app, which step
// aside while a presented sheet paints its own, and span the drawer while it is open.

import React, { useCallback, useMemo, useState } from "react";
import type { ToastArea } from "@/components/layout/toastArea";
import { ToastViewport, type WindowToasts } from "@/components/layout/ToastViewport";

interface OverlayHostApi {
  // Returns the release; a presentation holds one while its window is up.
  present: () => () => void;
  isWindowOpen: boolean;
}

const OverlayHostContext = React.createContext<OverlayHostApi | null>(null);
const SheetPresentedContext = React.createContext<boolean | null>(null);
const WindowToastsContext = React.createContext<WindowToasts | null>(null);

export interface OverlayHostProps {
  children: React.ReactNode;
  toasts: WindowToasts;
  isDrawerOpen?: boolean;
  // A page presented over the window hosts its own: its toasts anchor as a sheet's do, and leave while one is over it.
  isInSheet?: boolean;
  toastArea?: ToastArea | null;
  // In place of the capsule under the header, where the window puts its toasts elsewhere (the Mac's).
  viewport?: React.ReactNode;
  // A Mac window takes along what is presented over it when it closes, while its page stays.
  isWindowOpen?: boolean;
}

export function OverlayHost({ children, toasts, isDrawerOpen = false, isInSheet = false, toastArea = null, viewport, isWindowOpen = true }: OverlayHostProps): React.ReactElement {
  const [presentedCount, setPresentedCount] = useState<number>(0);
  const present = useCallback((): (() => void) => {
    setPresentedCount((count) => count + 1);
    return (): void => setPresentedCount((count) => Math.max(0, count - 1));
  }, []);
  const api = useMemo<OverlayHostApi>(() => ({ present, isWindowOpen }), [present, isWindowOpen]);
  const isSheetPresented = presentedCount > 0;
  return (
    <OverlayHostContext.Provider value={api}>
      <SheetPresentedContext.Provider value={isSheetPresented}>
        <WindowToastsContext.Provider value={toasts}>
          {children}
          {viewport !== undefined ? viewport : isInSheet && isSheetPresented ? null : (
            <ToastViewport toasts={toasts} isInSheet={isInSheet} area={toastArea} isSheetOpen={isSheetPresented} isDrawerOpen={isDrawerOpen} />
          )}
        </WindowToastsContext.Provider>
      </SheetPresentedContext.Provider>
    </OverlayHostContext.Provider>
  );
}

export function useOverlayHost(): OverlayHostApi {
  const api = React.useContext(OverlayHostContext);
  if (api === null) throw new Error("useOverlayHost must be used inside <OverlayHost>");
  return api;
}

// The window's toasts, for a presented sheet to draw over itself.
export function useWindowToasts(): WindowToasts {
  const toasts = React.useContext(WindowToastsContext);
  if (toasts === null) throw new Error("useWindowToasts must be used inside <OverlayHost>");
  return toasts;
}

// Whether a sheet with its own toasts is up over the window: the composer hands its keyboard back when it goes.
export function useIsSheetPresented(): boolean {
  const isSheetPresented = React.useContext(SheetPresentedContext);
  if (isSheetPresented === null) throw new Error("useIsSheetPresented must be used inside <OverlayHost>");
  return isSheetPresented;
}
