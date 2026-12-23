// Pure value strings for the Settings rows that open a page or a choice.

import { BYTES_PER_GB, BYTES_PER_MB } from "@/lib/constants/magic-numbers";
import { formatBytes } from "@/lib/format/formatBytes";
import { deviceNoun } from "@/lib/device/idiom";

// How many of the two excerpt instructions the user reworded; null means the shipped wording.
export function countCustomInstructions(
  deepDive: string | null,
  webSearch: string | null,
): number {
  return (deepDive !== null ? 1 : 0) + (webSearch !== null ? 1 : 0);
}

export function formatCustomCount(count: number): string {
  return count === 0 ? "Default" : `${count} custom`;
}

export function formatMemoryValue(isEnabled: boolean): string {
  return isEnabled ? "On" : "Off";
}

export function formatFactCount(count: number, max: number): string {
  return `${count} of ${max}`;
}

// A calm zero instead of the dash `formatBytes` uses for "nothing": the Clear chats row drops to it after a clear.
export function formatChatSize(bytes: number): string {
  return bytes > 0 ? formatBytes(bytes) : "0 KB";
}

export function formatClearChatsMessage(mineBytes: number, deviceBytes: number): string {
  // Every chat on the device is yours: one size says it, two equal ones read as a typo.
  if (mineBytes === deviceBytes) return `Your chats use ${formatChatSize(mineBytes)}. This can’t be undone.`;
  return `My chats use ${formatChatSize(mineBytes)}; all chats on this ${deviceNoun()} use ${formatChatSize(deviceBytes)}. This can’t be undone.`;
}

// One decimal of GB, as the Settings frame draws "2.6 GB"; the shared formatter keeps two.
function formatWeight(bytes: number): string {
  if (bytes >= BYTES_PER_GB) return `${(bytes / BYTES_PER_GB).toFixed(1)} GB`;
  return `${Math.round(bytes / BYTES_PER_MB)} MB`;
}

// Subtitle of Settings → On-device models: how many models sit on this phone and what they weigh.
export function formatOnDeviceSummary(count: number, totalBytes: number): string {
  if (count <= 0) return "None installed";
  const noun = count === 1 ? "model" : "models";
  return `${count} ${noun} · ${formatWeight(totalBytes)}`;
}
