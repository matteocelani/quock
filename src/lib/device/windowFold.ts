// Where the window bends while an iPhone Duo is half open. Null when flat, on every other device, on Android and in Jest.

import { requireOptionalNativeModule } from "expo";
import { useSyncExternalStore } from "react";
import type { Pose, Rect } from "@/lib/device/types";

interface WindowFoldModule {
  current: () => Rect | null;
  addListener: (event: "onChange", listener: (change: { fold: Rect | null }) => void) => { remove: () => void };
}

const FLAT: Pose = { kind: "flat", fold: null };
const native = requireOptionalNativeModule<WindowFoldModule>("WindowFold");

let fold: Rect | null = native?.current() ?? null;

function subscribe(onStoreChange: () => void): () => void {
  if (native === null) return () => {};
  const subscription = native.addListener("onChange", (change) => {
    fold = change.fold;
    onStoreChange();
  });
  // A change between the module's load and this subscription sent its event to nobody.
  const latest = native.current();
  if (JSON.stringify(latest) !== JSON.stringify(fold)) {
    fold = latest;
    onStoreChange();
  }
  return () => subscription.remove();
}

export function useWindowFold(): Rect | null {
  return useSyncExternalStore(subscribe, () => fold);
}

// A vertical band folds the window like a book, a horizontal one stands it on a table.
export function poseForFold(band: Rect | null): Pose {
  if (band === null) return FLAT;
  return { kind: band.height > band.width ? "book" : "tabletop", fold: band };
}
