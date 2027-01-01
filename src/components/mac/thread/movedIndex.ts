import type { MacKey } from "@/lib/mac/MacKeys";

// Where an arrow leads in a list of `count` rows; -1 is no row yet. It stops at the ends, as a Mac list does.
export function movedIndex(from: number, key: MacKey, count: number): number {
  if (count === 0) return -1;
  if (key === "down") return Math.min(from + 1, count - 1);
  if (key === "up") return from < 0 ? count - 1 : Math.max(from - 1, 0);
  return from;
}
