// Human-readable byte size for attachment chips and the Settings storage summary: "47 KB", "12.4 MB", "1.50 GB". 1024-base, because SQLite's `LENGTH(blob)` counts bytes.

import { BYTES_PER_GB, BYTES_PER_MB } from "@/lib/constants/magic-numbers";

const BYTES_PER_KB = 1024;

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "—";
  if (bytes < BYTES_PER_KB) return `${bytes} B`;
  if (bytes < BYTES_PER_MB) return `${Math.round(bytes / BYTES_PER_KB)} KB`;
  // One decimal only when it says something: "38 MB", "12.4 MB", as the frames write them.
  if (bytes < BYTES_PER_GB) return `${(bytes / BYTES_PER_MB).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(bytes / BYTES_PER_GB).toFixed(2)} GB`;
}
