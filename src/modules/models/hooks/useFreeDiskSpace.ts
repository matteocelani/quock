// Free storage on this phone, read when the picker opens and again whenever a download or a removal changes it.

import { useEffect, useState } from "react";
import { readFreeBytes } from "@/modules/models/lib/freeDiskSpace";

export function useFreeDiskSpace(isEnabled: boolean, refreshKey: unknown): number | null {
  const [freeBytes, setFreeBytes] = useState<number | null>(null);
  useEffect(() => {
    if (!isEnabled) return;
    setFreeBytes(readFreeBytes());
  }, [isEnabled, refreshKey]);
  return freeBytes;
}
