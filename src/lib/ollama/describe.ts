// Turns the raw connection state into the one state the interface words, with the waits that keep a quick check silent.

import { OLLAMA_SILENT_CHECK_MS, OLLAMA_SLOW_START_MS } from "@/lib/ollama/constants";
import type { OllamaPhase } from "@/lib/stores/ollama.store";

export type OllamaStatus =
  | "running"
  // Under 600 ms: say nothing.
  | "checking"
  | "looking"
  | "notRunning"
  | "notInstalled"
  | "starting"
  | "slowToStart"
  | "tooOld"
  | "refused";

export interface OllamaFacts {
  phase: OllamaPhase;
  checkingSince: number | null;
  openedAt: number | null;
  isAppInstalled: boolean | null;
  hasSeenOllama: boolean;
}

export interface OllamaDescription {
  status: OllamaStatus;
  // Quock can open the Ollama app; otherwise the person starts it the way they usually do.
  canOpen: boolean;
  // When the description changes by itself, or null.
  changesAt: number | null;
}

export function describeOllama(facts: OllamaFacts, now: number): OllamaDescription {
  const { phase, checkingSince, openedAt, isAppInstalled, hasSeenOllama } = facts;
  const canOpen = isAppInstalled === true;
  const settled = (status: OllamaStatus): OllamaDescription => ({ status, canOpen, changesAt: null });
  if (phase === "running" || phase === "tooOld" || phase === "refused") return settled(phase);
  if (openedAt !== null) {
    const slowAt = openedAt + OLLAMA_SLOW_START_MS;
    return now < slowAt ? { status: "starting", canOpen, changesAt: slowAt } : settled("slowToStart");
  }
  if (phase === "unknown") {
    // No check has started, and off the Mac none ever does: nothing to wait for.
    if (checkingSince === null) return settled("checking");
    const looksAt = checkingSince + OLLAMA_SILENT_CHECK_MS;
    return now < looksAt ? { status: "checking", canOpen, changesAt: looksAt } : settled("looking");
  }
  return settled(canOpen || hasSeenOllama ? "notRunning" : "notInstalled");
}
