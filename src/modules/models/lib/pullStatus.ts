// What a download through the Mac's Ollama says under its name, and what can be done about it. Pure.

import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";
import { timeLeftLabel } from "@/modules/models/lib/downloadStatus";
import { formatModelBytes, formatProgressBytes } from "@/modules/models/lib/localModels";
import { localModelLabel } from "@/modules/models/lib/macModelWords";
import { pullSecondsLeft } from "@/modules/models/lib/pullTally";

// The one thing to do beside ✕.
export type PullAction = "pause" | "resume" | "editName" | "openOllama" | "tryAgain";

export interface PullContext {
  isOllamaRunning: boolean;
  // Quock can open the Ollama app.
  canOpen: boolean;
  version: string | null;
}

export interface PullDescription {
  detail: string;
  action: PullAction | null;
  // Shown, and waiting for Ollama to answer.
  isActionDisabled: boolean;
  isMoving: boolean;
}

function stoppedAt(words: string, completed: number, join = " at "): string {
  return completed > 0 ? `${words}${join}${formatModelBytes(completed)}` : words;
}

function runningDetail({ tally }: OllamaPull, now: number): string {
  const progress = formatProgressBytes(tally.completed, tally.total);
  const secondsLeft = pullSecondsLeft(tally, now);
  const left = secondsLeft === null ? null : timeLeftLabel(secondsLeft);
  return left === null ? progress : `${progress} · ${left}`;
}

function ollamaStoppedDetail(completed: number, isOllamaRunning: boolean): string {
  const place = stoppedAt("Stopped", completed);
  if (isOllamaRunning) return place;
  return completed > 0 ? `Ollama isn't running. ${place}` : "Ollama isn't running.";
}

function needsNewerDetail(neededVersion: string | null, version: string | null): string {
  if (neededVersion === null) return "Ollama needs an update";
  const need = `Needs Ollama ${neededVersion} or later.`;
  return version === null ? need : `${need} This Mac has ${version}.`;
}

function describeFailure(pull: OllamaPull, context: PullContext): Pick<PullDescription, "detail" | "action"> {
  const { completed } = pull.tally;
  switch (pull.failure) {
    case "ollamaStopped":
      return { detail: ollamaStoppedDetail(completed, context.isOllamaRunning), action: "resume" };
    case "connectionLost":
      return { detail: stoppedAt("Connection lost", completed), action: "resume" };
    case "notFound":
      return { detail: `Ollama has no model called “${localModelLabel(pull.model)}”`, action: "editName" };
    case "needsNewerOllama":
      return { detail: needsNewerDetail(pull.neededVersion, context.version), action: context.canOpen ? "openOllama" : null };
    case "needsMlx":
      return { detail: "This version of the model doesn't run on this Mac.", action: null };
    case "diskFull":
      return { detail: "Not enough space on this Mac.", action: "resume" };
    default:
      return { detail: "Couldn't download this model.", action: "tryAgain" };
  }
}

export function describePull(pull: OllamaPull, context: PullContext, now: number): PullDescription {
  const moving = (detail: string, action: PullAction | null): PullDescription => ({
    detail,
    action,
    isActionDisabled: false,
    isMoving: true,
  });
  const { completed } = pull.tally;
  if (pull.status === "starting") return moving("Starting…", null);
  if (pull.status === "verifying") return moving("Checking…", null);
  if (pull.status === "running") return moving(runningDetail(pull, now), "pause");
  const stopped: Pick<PullDescription, "detail" | "action"> =
    pull.status === "paused"
      ? { detail: stoppedAt("Paused", completed), action: "resume" }
      : pull.status === "stoppedByQuit"
        ? { detail: stoppedAt("Stopped when Quock closed", completed, ", at "), action: "resume" }
        : describeFailure(pull, context);
  const needsOllama = stopped.action === "resume" || stopped.action === "tryAgain";
  return { ...stopped, isActionDisabled: needsOllama && !context.isOllamaRunning, isMoving: false };
}
