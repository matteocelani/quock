// Runs the downloads. Ollama has no way to pause or cancel one but to close its request, and the same request again
// carries on from the files it kept.

import { OLLAMA_ROUTES } from "@/lib/api/config";
import { NetworkError, OllamaError, type OllamaFailureReason } from "@/lib/api/errors";
import { readJsonl } from "@/lib/api/jsonl";
import { ollamaClient } from "@/lib/ollama/client";
import { checkOllama } from "@/lib/ollama/connection";
import { OLLAMA_IDLE_DEADLINE_MS } from "@/lib/ollama/constants";
import { withTag } from "@/lib/ollama/modelNames";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { PULL_SAVE_INTERVAL_MS, PULL_UPDATE_INTERVAL_MS } from "@/modules/models/constants";
import { addPullLine, type PullLine, type PullTally, resumeTally } from "@/modules/models/lib/pullTally";
import { writeUnfinishedPulls } from "@/modules/models/lib/unfinishedPulls";
import {
  type OllamaPull,
  type OllamaPullFailure,
  useOllamaPullsStore,
} from "@/modules/models/stores/ollamaPulls.store";

const FAILURES: Readonly<Partial<Record<OllamaFailureReason, OllamaPullFailure>>> = {
  stopped: "ollamaStopped",
  modelMissing: "notFound",
  needsNewerOllama: "needsNewerOllama",
  needsMlx: "needsMlx",
  diskFull: "diskFull",
  connectionLost: "connectionLost",
};

const running = new Map<string, AbortController>();

function save(): void {
  const pulls = [...useOllamaPullsStore.getState().pulls.values()];
  writeUnfinishedPulls(
    pulls.map(({ model, status, tally, failure, neededVersion }) => ({
      model,
      completed: tally.completed,
      total: tally.total,
      failure,
      neededVersion,
      isPaused: status === "paused",
    })),
  );
}

function put(pull: OllamaPull): void {
  useOllamaPullsStore.getState().put(pull);
}

function statusOf(tally: PullTally): OllamaPull["status"] {
  if (tally.isVerifying) return "verifying";
  return tally.total > 0 ? "running" : "starting";
}

async function readPull(model: string, first: PullTally, signal: AbortSignal): Promise<void> {
  const client = ollamaClient();
  const response = await client.stream(OLLAMA_ROUTES.pull, { method: "POST", body: JSON.stringify({ model }) }, signal);
  if (response.body === null) throw new NetworkError();
  let tally = first;
  let shownAt = 0;
  let savedAt = Date.now();
  for await (const line of readJsonl<PullLine>(response.body, OLLAMA_IDLE_DEADLINE_MS)) {
    const now = Date.now();
    const next = addPullLine(tally, line, now);
    const hasTurned = statusOf(next) !== statusOf(tally);
    tally = next;
    if (signal.aborted) return;
    if (tally.isDone) return;
    if (!hasTurned && now - shownAt < PULL_UPDATE_INTERVAL_MS) continue;
    shownAt = now;
    put({ model, status: statusOf(tally), tally, failure: null, neededVersion: null });
    if (now - savedAt < PULL_SAVE_INTERVAL_MS) continue;
    savedAt = now;
    save();
  }
  // The stream closed politely before the end, which only Ollama quitting or a lost connection does.
  throw new NetworkError();
}

async function failureOf(err: unknown): Promise<Pick<OllamaPull, "failure" | "neededVersion">> {
  if (err instanceof OllamaError) {
    return { failure: FAILURES[err.reason] ?? "other", neededVersion: err.detail.neededVersion ?? null };
  }
  // A broken stream looks the same whether Ollama quit or its own connection dropped, so Ollama is asked.
  await checkOllama();
  const isStopped = useOllamaStore.getState().phase !== "running";
  return { failure: isStopped ? "ollamaStopped" : "connectionLost", neededVersion: null };
}

// Ollama takes a name in any case, so "Gemma4:12b" carries on the download of "gemma4:12b".
function knownSpelling(model: string): string {
  const known = [...useOllamaPullsStore.getState().pulls.keys()];
  return known.find((name) => name.toLowerCase() === model.toLowerCase()) ?? model;
}

// Starts a download, or carries on one that was paused or stopped. True once the model is installed, false when it
// stopped for any reason; the reason is in the store. The download leaves its list only after `onInstalled`, which reads
// the installed models again: between the two lists an Ollama with one model would look empty.
export async function startOllamaPull(name: string, onInstalled?: () => Promise<void>): Promise<boolean> {
  const model = knownSpelling(withTag(name));
  if (running.has(model)) return false;
  const controller = new AbortController();
  running.set(model, controller);
  const before = useOllamaPullsStore.getState().pulls.get(model);
  const first = resumeTally(before?.tally ?? { completed: 0, total: 0, fraction: null });
  put({ model, status: "starting", tally: first, failure: null, neededVersion: null });
  save();
  try {
    await readPull(model, first, controller.signal);
    if (controller.signal.aborted) return false;
    await onInstalled?.();
    useOllamaPullsStore.getState().remove(model);
    return true;
  } catch (err) {
    if (controller.signal.aborted) return false;
    console.warn("startOllamaPull: the download stopped", err);
    const reason = await failureOf(err);
    const current = useOllamaPullsStore.getState().pulls.get(model);
    if (current !== undefined && !controller.signal.aborted) put({ ...current, status: "failed", ...reason });
    return false;
  } finally {
    if (running.get(model) === controller) running.delete(model);
    save();
  }
}

function stop(model: string): void {
  running.get(model)?.abort();
  running.delete(model);
}

// Ollama keeps what has arrived, unless it restarts more than an hour later.
export function pauseOllamaPull(model: string): void {
  const pull = useOllamaPullsStore.getState().pulls.get(model);
  if (pull === undefined || !running.has(model)) return;
  stop(model);
  put({ ...pull, status: "paused" });
  save();
}

export function cancelOllamaPull(model: string): void {
  stop(model);
  useOllamaPullsStore.getState().remove(model);
  save();
}
