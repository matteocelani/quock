// How many rows a plain scrolling list draws: a screenful at first, then the rest a few at a time while the app is idle.

import { useEffect, useState } from "react";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";

// Few enough that a tap or a scroll never waits long behind one step.
const ROWS_PER_STEP = 10;

export function useGrowingRows(rowCount: number, initialScrollY = 0): number {
  const { window } = useDevice();
  const [added, setAdded] = useState<number>(0);
  const rowLimit = Math.ceil((window.height + initialScrollY) / componentLayout.drawer.rowMinHeight) + added;
  const isComplete = rowLimit >= rowCount;
  useEffect(() => {
    if (isComplete) return;
    const step = requestIdleCallback(() => setAdded((n) => n + ROWS_PER_STEP));
    return (): void => cancelIdleCallback(step);
  }, [isComplete, added]);
  return rowLimit;
}
