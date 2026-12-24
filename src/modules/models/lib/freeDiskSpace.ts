// The one reader of this device's free storage, shared by the picker, the storage retry and a failed download.

import { Paths } from "expo-file-system";

// Null when the system will not say; callers treat that as unknown, never as zero.
export function readFreeBytes(): number | null {
  try {
    return Paths.availableDiskSpace;
  } catch (err: unknown) {
    console.warn("readFreeBytes: could not read free space", err);
    return null;
  }
}
