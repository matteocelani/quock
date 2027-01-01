// A reply from the Ollama on this Mac. The wire is the cloud's; what differs is a model that may first load for
// minutes, a context cut without a word, and failures that arrive inside a stream that began well.

import type { ApiClient } from "@/lib/api/client";
import {
  AuthRequiredError,
  CloudAPIError,
  ContextTooLongError,
  deriveMessageErrorCode,
  NetworkError,
  OllamaError,
} from "@/lib/api/errors";
import type { RunDetail } from "@/lib/db/messageExtrasRepository";
import type { MessageErrorCode } from "@/lib/db/types";
import { checkOllama } from "@/lib/ollama/connection";
import { OLLAMA_IDLE_DEADLINE_MS } from "@/lib/ollama/constants";
import { isOllamaLocalModelName, withTag } from "@/lib/ollama/modelNames";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { asChatId } from "@/lib/types/ids";
import {
  type ChatEventUnion,
  sendChatMessage,
  type SendMessageOptions,
  type WireChatMessage,
} from "@/modules/chat/api/chat";
import { stopTitles } from "@/modules/chat/lib/runningTitles";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import { listLoadedModels } from "@/modules/models/api/ollamaModels";

// A system message of ours replaces the one the model was built with, so the model's own goes first inside it.
export function withModelInstructions(
  messages: WireChatMessage[],
  instructions: string | null,
): WireChatMessage[] {
  const [first, ...rest] = messages;
  if (instructions === null || first?.role !== "system") return messages;
  return [{ ...first, content: `${instructions}\n\n${first.content}` }, ...rest];
}

// Leaves out the older half of the turns before the last question, or null when there are none. A continuation's ask is
// not that question: without the real one and its half answer the model would invent the rest.
export function dropOldestTurns(
  messages: readonly WireChatMessage[],
  isContinuation = false,
): WireChatMessage[] | null {
  const head = messages.findIndex((m) => m.role !== "system");
  const starts = messages.flatMap((m, index) => (m.role === "user" ? [index] : []));
  const earlier = starts.length - (isContinuation ? 2 : 1);
  if (head < 0 || earlier < 1) return null;
  const from = starts[Math.ceil(earlier / 2)];
  return [...messages.slice(0, head), ...messages.slice(from)];
}

function isTyped(err: unknown): boolean {
  return (
    err instanceof OllamaError ||
    err instanceof CloudAPIError ||
    err instanceof AuthRequiredError ||
    err instanceof ContextTooLongError
  );
}

// A stream that just ends: from a model on this Mac it means Ollama went away, from a cloud one that the network did.
function describeBreak(err: unknown, isLocal: boolean): Error {
  if (err instanceof AuthRequiredError) useOllamaStore.getState().requestAccountCheck();
  if (isTyped(err)) return err as Error;
  if (!isLocal) return err instanceof NetworkError ? err : new NetworkError(err);
  void checkOllama();
  return new OllamaError("stopped", {}, err);
}

async function noteIfLoading(client: ApiClient, run: number, model: string, signal?: AbortSignal): Promise<void> {
  try {
    const loaded = await listLoadedModels(client, signal);
    const hasAnswered = useOllamaRunsStore.getState().runs.find((r) => r.id === run)?.hasAnswered ?? true;
    if (!hasAnswered && !loaded.some((m) => withTag(m.model) === withTag(model))) {
      useOllamaRunsStore.getState().noteLoading(run);
    }
  } catch (err) {
    // Only the "Loading" line depends on it; the reply itself says what is wrong.
    console.warn("ollamaReply: could not tell whether the model is loaded", err);
  }
}

async function* sendLocal(client: ApiClient, opts: SendMessageOptions): AsyncGenerator<ChatEventUnion> {
  const { begin, noteAnswer, end } = useOllamaRunsStore.getState();
  stopTitles();
  const run = begin(asChatId(opts.chatId), opts.model);
  let hasAnswered = false;
  let messages = opts.messages;
  try {
    void noteIfLoading(client, run, opts.model, opts.signal);
    while (true) {
      try {
        // Asked to refuse: left to itself Ollama drops the start of a long chat and never says so.
        const ask = { ...opts, messages, deadlineMs: OLLAMA_IDLE_DEADLINE_MS, shouldRefuseOverflow: true };
        for await (const event of sendChatMessage(client, ask)) {
          if (!hasAnswered) noteAnswer(run);
          hasAnswered = true;
          yield event;
        }
        return;
      } catch (err) {
        const shorter = err instanceof ContextTooLongError && !hasAnswered ? dropOldestTurns(messages, opts.isContinuation) : null;
        if (shorter === null) throw err;
        messages = shorter;
        opts.onShortened?.(opts.messages.length - shorter.length);
      }
    }
  } finally {
    end(run);
  }
}

// `sendChatMessage` for the Mac's Ollama, local and cloud models alike; throws only typed errors, or the abort.
export async function* sendOllamaChatMessage(
  client: ApiClient,
  opts: SendMessageOptions,
): AsyncGenerator<ChatEventUnion> {
  const isLocal = isOllamaLocalModelName(opts.model);
  try {
    yield* isLocal ? sendLocal(client, opts) : sendChatMessage(client, opts);
  } catch (err) {
    if (opts.signal?.aborted === true) throw err;
    throw describeBreak(err, isLocal);
  }
}

// The words already written are worth keeping: the reply ends as interrupted, and Continue goes on from there.
export function isConnectionLost(err: unknown): boolean {
  if (err instanceof OllamaError) return err.reason === "stopped" || err.reason === "connectionLost";
  return err instanceof NetworkError;
}

export function replyErrorCode(client: ApiClient, err: unknown): MessageErrorCode {
  const isSignedOut = client.backend === "ollama" && err instanceof AuthRequiredError;
  return isSignedOut ? "signedOut" : deriveMessageErrorCode(err);
}

// The figures a failed reply's card quotes, or null when the failure gave none.
export function failureDetail(err: unknown): RunDetail | null {
  if (!(err instanceof OllamaError)) return null;
  return Object.values(err.detail).some((value) => value !== undefined) ? err.detail : null;
}
