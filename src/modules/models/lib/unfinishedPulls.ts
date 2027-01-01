// The Ollama downloads Quock has not seen to their end, kept across launches: Ollama itself lists none, and it drops a
// download when Quock closes. Names and bytes only.

import { mmkvStorage } from "@/lib/stores/mmkv-storage";

const UNFINISHED_PULLS_KEY = "quock.ollamaPulls.v1";

export interface UnfinishedOllamaPull {
  model: string;
  completed: number;
  total: number;
}

function isUnfinishedPull(value: unknown): value is UnfinishedOllamaPull {
  const entry = value as Partial<UnfinishedOllamaPull> | null;
  return typeof entry?.model === "string" && typeof entry.completed === "number" && typeof entry.total === "number";
}

export function readUnfinishedPulls(): UnfinishedOllamaPull[] {
  const stored = mmkvStorage.getItem(UNFINISHED_PULLS_KEY);
  if (typeof stored !== "string") return [];
  try {
    const pulls: unknown = JSON.parse(stored);
    return Array.isArray(pulls) ? pulls.filter(isUnfinishedPull) : [];
  } catch (err) {
    console.warn("readUnfinishedPulls: unreadable list, starting without it", err);
    return [];
  }
}

export function writeUnfinishedPulls(pulls: readonly UnfinishedOllamaPull[]): void {
  if (pulls.length === 0) mmkvStorage.removeItem(UNFINISHED_PULLS_KEY);
  else {
    const kept = pulls.map(({ model, completed, total }) => ({ model, completed, total }));
    mmkvStorage.setItem(UNFINISHED_PULLS_KEY, JSON.stringify(kept));
  }
}
