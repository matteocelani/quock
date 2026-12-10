// Pure value strings for the Settings rows that open a page or a choice.

import { formatBytes } from "@/modules/chat/lib/formatBytes";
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
