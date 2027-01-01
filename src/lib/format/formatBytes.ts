// Human-readable byte size for attachment chips and the Settings storage summary: "47 KB", "12.4 MB", "1.50 GB". 1024-base on the phones; the Mac counts in thousands, as the Finder does.

import { BYTES_PER_GB, BYTES_PER_MB, DECIMAL_BYTES_PER_GB, DECIMAL_BYTES_PER_MB } from "@/lib/constants/magic-numbers";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";

const KB = IS_MAC_BUILD ? 1000 : 1024;
const MB = IS_MAC_BUILD ? DECIMAL_BYTES_PER_MB : BYTES_PER_MB;
const GB = IS_MAC_BUILD ? DECIMAL_BYTES_PER_GB : BYTES_PER_GB;

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "—";
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / KB)} KB`;
  // One decimal only when it says something: "38 MB", "12.4 MB", as the frames write them.
  if (bytes < GB) return `${(bytes / MB).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(bytes / GB).toFixed(2)} GB`;
}
