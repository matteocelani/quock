// The Ollama downloads Quock has not seen to their end, kept across launches: Ollama itself lists none, and it drops a
// download when Quock closes.

import { mmkvStorage } from "@/lib/stores/mmkv-storage";
import type { OllamaPullFailure, OllamaPullStatus } from "@/modules/models/stores/ollamaPulls.store";

const UNFINISHED_PULLS_KEY = "quock.ollamaPulls.v1";

export interface UnfinishedOllamaPull {
  model: string;
  completed: number;
  total: number;
  // Why it had stopped before Quock closed, or null when closing is what stopped it.
  failure?: OllamaPullFailure | null;
  neededVersion?: string | null;
  // The person had paused it, so closing did not stop it.
  isPaused?: boolean;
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

export function statusAtLaunch({ failure, isPaused }: UnfinishedOllamaPull): OllamaPullStatus {
  if (failure !== null && failure !== undefined) return "failed";
  return isPaused === true ? "paused" : "stoppedByQuit";
}

export function writeUnfinishedPulls(pulls: readonly UnfinishedOllamaPull[]): void {
  if (pulls.length === 0) mmkvStorage.removeItem(UNFINISHED_PULLS_KEY);
  else {
    mmkvStorage.setItem(UNFINISHED_PULLS_KEY, JSON.stringify(pulls));
  }
}
