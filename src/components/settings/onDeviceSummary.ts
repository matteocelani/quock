// Subtitle of Settings → On-device models: how many models sit on this phone and what they weigh.

import { formatBytes } from "@/modules/chat/lib/formatBytes";

export function formatOnDeviceSummary(count: number, totalBytes: number): string {
  if (count <= 0) return "None installed";
  const noun = count === 1 ? "model" : "models";
  return `${count} ${noun} · ${formatBytes(totalBytes)}`;
}
