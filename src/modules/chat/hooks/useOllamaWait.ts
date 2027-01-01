import React from "react";
import type { ChatId } from "@/lib/types/ids";
import { OLLAMA_SLOW_LOAD_MS } from "@/modules/chat/constants";
import { type OllamaRun, useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";

export type OllamaWait =
  // `isSlow` once the model has been loading long enough to say why.
  | { kind: "loading"; model: string; isSlow: boolean }
  // The same model is writing in `chatId` first.
  | { kind: "queued"; model: string; chatId: ChatId };

function firstAhead(runs: readonly OllamaRun[], own: OllamaRun | undefined): OllamaRun | undefined {
  if (own === undefined || own.hasAnswered) return undefined;
  return runs.find((run) => run.model === own.model && run.id < own.id && run.chatId !== own.chatId);
}

// What this chat's reply waits for before its first word, or null. Null off the Mac and for cloud models.
export function useOllamaWait(chatId: ChatId): OllamaWait | null {
  const own = useOllamaRunsStore((s) => s.runs.findLast((run) => run.chatId === chatId));
  const ahead = useOllamaRunsStore((s) => firstAhead(s.runs, own));
  const loadingSince = own?.isLoading === true ? own.startedAt : null;
  const [slowSince, setSlowSince] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (loadingSince === null) return;
    const timer = setTimeout(() => setSlowSince(loadingSince), loadingSince + OLLAMA_SLOW_LOAD_MS - Date.now());
    return () => clearTimeout(timer);
  }, [loadingSince]);
  if (own === undefined) return null;
  if (ahead !== undefined) return { kind: "queued", model: own.model, chatId: ahead.chatId };
  return own.isLoading ? { kind: "loading", model: own.model, isSlow: slowSince === own.startedAt } : null;
}

// Whether a model on this Mac is writing or about to write, in any chat: it must not be removed meanwhile.
export function useIsModelReplying(model: string): boolean {
  return useOllamaRunsStore((s) => s.runs.some((run) => run.model === model));
}
