// Free storage on this phone, read when the picker opens and again whenever a download or a removal changes it.

import { useEffect, useState } from "react";
import { Paths } from "expo-file-system";

export function useFreeDiskSpace(isEnabled: boolean, refreshKey: unknown): number | null {
  const [freeBytes, setFreeBytes] = useState<number | null>(null);
  useEffect(() => {
    if (!isEnabled) return;
    try {
      setFreeBytes(Paths.availableDiskSpace);
    } catch (err: unknown) {
      console.warn("useFreeDiskSpace: could not read free space", err);
      setFreeBytes(null);
    }
  }, [isEnabled, refreshKey]);
  return freeBytes;
}
