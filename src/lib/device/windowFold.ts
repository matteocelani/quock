// What only UIKit knows of the window: where it bends while an iPhone Duo is half open, and how an iPad's window sits on
// the display. Nothing to report on every other device, on Android and in Jest.

import { requireOptionalNativeModule } from "expo";
import { useSyncExternalStore } from "react";
import type { Pose, Rect } from "@/lib/device/types";

interface WindowReport {
  fold: Rect | null;
  // Where the page may start below an iPad window's own controls; 0 when it has none.
  controlsTop: number;
  // From the window's bottom edge to the display's.
  gapBelow: number;
}

interface WindowFoldModule {
  current: () => WindowReport;
  addListener: (event: "onChange", listener: (report: WindowReport) => void) => { remove: () => void };
}

export const FLAT_POSE: Pose = { kind: "flat", fold: null };
const PLAIN: WindowReport = { fold: null, controlsTop: 0, gapBelow: 0 };
const native = requireOptionalNativeModule<WindowFoldModule>("WindowFold");

let report: WindowReport = native?.current() ?? PLAIN;

// The same fold keeps its object, so a report that says nothing new lays nothing out again.
function take(next: WindowReport): boolean {
  const isSameFold = foldKey(next.fold) === foldKey(report.fold);
  if (isSameFold && next.controlsTop === report.controlsTop && next.gapBelow === report.gapBelow) return false;
  report = isSameFold ? { ...next, fold: report.fold } : next;
  return true;
}

function foldKey(fold: Rect | null): string | null {
  return fold === null ? null : [fold.x, fold.y, fold.width, fold.height].join();
}

export function subscribeToWindow(onStoreChange: () => void): () => void {
  if (native === null) return () => {};
  const subscription = native.addListener("onChange", (next) => {
    // Every subscriber hears the event and only the first one takes it, so each is told and reads its own snapshot.
    take(next);
    onStoreChange();
  });
  // A change between the module's load and this subscription sent its event to nobody.
  if (take(native.current())) onStoreChange();
  return () => subscription.remove();
}

export function useWindowFold(): Rect | null {
  return useSyncExternalStore(subscribeToWindow, () => report.fold);
}

export function useWindowControlsTop(): number {
  return useSyncExternalStore(subscribeToWindow, () => report.controlsTop);
}

export function gapBelowWindow(): number {
  return report.gapBelow;
}

export function useGapBelowWindow(): number {
  return useSyncExternalStore(subscribeToWindow, gapBelowWindow);
}

// A vertical band folds the window like a book, a horizontal one stands it on a table.
export function poseForFold(band: Rect | null): Pose {
  if (band === null) return FLAT_POSE;
  return { kind: band.height > band.width ? "book" : "tabletop", fold: band };
}
