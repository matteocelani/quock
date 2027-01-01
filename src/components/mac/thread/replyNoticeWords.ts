// What VoiceOver says when a reply fails in front of the person: the words of its card, read at that moment.

import type { QueryClient } from "@tanstack/react-query";
import { macReplyNotice } from "@/components/mac/thread/replyNoticeCopy";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { isOllamaLocalModelName, withTag } from "@/lib/ollama/modelNames";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import type { SendBlockReason } from "@/modules/chat/hooks/useSendBlock";
import { useOllamaRunsStore, type OllamaRun } from "@/modules/chat/stores/ollamaRuns.store";
import type { LoadedModel } from "@/modules/models/api/ollamaModels";

// The largest other model in memory, unless it is writing for another chat.
export function modelInTheWay(
  model: string | null,
  loaded: readonly LoadedModel[],
  runs: readonly OllamaRun[],
): LoadedModel | null {
  const others = loaded.filter(
    (entry) => entry.model !== withTag(model ?? "") && !runs.some((run) => withTag(run.model) === entry.model),
  );
  return others.reduce<LoadedModel | null>(
    (most, entry) => (most === null || entry.memoryBytes > most.memoryBytes ? entry : most),
    null,
  );
}

// What the lines around the composer would say for the same failure, or null when they say nothing of it.
export function replyBlockReason({ model, errorCode }: Pick<DbMessage, "model" | "errorCode">): SendBlockReason | null {
  switch (errorCode) {
    case "ollamaStopped":
      return "ollamaNotRunning";
    case "network":
      return isOllamaLocalModelName(model ?? "") ? "ollamaNotRunning" : null;
    case "ollamaRefused":
    case "cloudOff":
    case "signedOut":
    case "noConsent":
    case "accountChanged":
    case "modelMissing":
      return errorCode;
    default:
      return null;
  }
}

export function readReplyNoticeWords(
  queryClient: QueryClient,
  { model, errorCode }: DbMessage,
  extras: MessageExtras | undefined,
): string {
  const { phase, version } = useOllamaStore.getState();
  const loaded = queryClient.getQueryData<LoadedModel[]>(queryKeys.ollamaLoaded()) ?? [];
  const { title, detail } = macReplyNotice(errorCode, {
    model,
    isLocal: isOllamaLocalModelName(model ?? ""),
    resetAt: extras?.errorResetAt ?? null,
    ...(extras?.runDetail !== undefined ? { detail: extras.runDetail } : {}),
    isOllamaRunning: phase === "running",
    ollamaVersion: version,
    loaded: errorCode === "lowMemory" ? modelInTheWay(model, loaded, useOllamaRunsStore.getState().runs) : null,
    isModelBack: false,
  });
  return [title, detail].filter((part) => part !== undefined).join(" ");
}
