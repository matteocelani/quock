// Adds up the lines of an Ollama download. Ollama reports each layer apart and announces it only when its turn comes,
// so the total grows on the way; what is shown here never goes back.

import { MS_PER_SECOND } from "@/lib/constants/magic-numbers";
import { ollamaErrorFromText } from "@/lib/api/ollamaErrors";
import {
  ESTIMATE_MIN_BYTES,
  PULL_ESTIMATE_DELAY_MS,
  PULL_MAX_UNFINISHED_FRACTION,
  PULL_MIN_KNOWN_BYTES,
} from "@/modules/models/constants";

export interface PullLine {
  status?: string;
  digest?: string;
  total?: number;
  completed?: number;
  error?: unknown;
}

interface PullLayer {
  total: number;
  completed: number;
  // What was here when this run began: it cost no time, so it says nothing about the speed.
  startCompleted: number;
}

export interface PullTally {
  layers: ReadonlyMap<string, PullLayer>;
  completed: number;
  total: number;
  // 0 to 1, or null while too little is known to draw a bar.
  fraction: number | null;
  // When this run's first bytes were counted.
  startedAt: number | null;
  // Everything is in, and Ollama is checking it.
  isVerifying: boolean;
  isDone: boolean;
}

export const EMPTY_TALLY: PullTally = {
  layers: new Map(),
  completed: 0,
  total: 0,
  fraction: null,
  startedAt: null,
  isVerifying: false,
  isDone: false,
};

// What a new run knows of the one before: the figures on screen stay until it passes them.
export function resumeTally({ completed, total, fraction }: Pick<PullTally, "completed" | "total" | "fraction">): PullTally {
  return { ...EMPTY_TALLY, completed, total, fraction };
}

const VERIFYING = /^(?:verifying|writing manifest|removing)/;
const SUCCESS = "success";

function sumOf(layers: ReadonlyMap<string, PullLayer>, pick: (layer: PullLayer) => number): number {
  return [...layers.values()].reduce((sum, layer) => sum + pick(layer), 0);
}

// Throws the typed error of a line that reports a failure: they arrive inside a stream that began with a 200.
export function addPullLine(tally: PullTally, line: PullLine, now: number): PullTally {
  if (line.error !== undefined) throw ollamaErrorFromText(JSON.stringify({ error: line.error }));
  if (line.status === SUCCESS) return { ...tally, fraction: 1, isVerifying: false, isDone: true };
  if (line.digest === undefined || line.total === undefined || line.total <= 0) {
    return { ...tally, isVerifying: VERIFYING.test(line.status ?? "") };
  }
  const known = tally.layers.get(line.digest);
  const completed = Math.min(line.total, Math.max(known?.completed ?? 0, line.completed ?? 0));
  const layer: PullLayer = { total: line.total, completed, startCompleted: known?.startCompleted ?? completed };
  const layers = new Map(tally.layers).set(line.digest, layer);
  const allCompleted = sumOf(layers, (l) => l.completed);
  const allTotal = sumOf(layers, (l) => l.total);
  const isBarKnown = allTotal >= PULL_MIN_KNOWN_BYTES || tally.fraction !== null;
  const fraction = Math.min(PULL_MAX_UNFINISHED_FRACTION, allCompleted / allTotal);
  return {
    layers,
    completed: Math.max(tally.completed, allCompleted),
    total: Math.max(tally.total, allTotal),
    fraction: isBarKnown ? Math.max(tally.fraction ?? 0, fraction) : null,
    startedAt: tally.startedAt ?? now,
    isVerifying: false,
    isDone: false,
  };
}

// Seconds left, or null while a guess would be a bad one.
export function pullSecondsLeft(tally: PullTally, now: number): number | null {
  const { layers, startedAt, isVerifying, isDone } = tally;
  if (startedAt === null || isVerifying || isDone) return null;
  const elapsed = now - startedAt;
  if (elapsed <= 0 || (layers.size < 2 && elapsed < PULL_ESTIMATE_DELAY_MS)) return null;
  const received = sumOf(layers, (l) => l.completed - l.startCompleted);
  const left = sumOf(layers, (l) => l.total - l.completed);
  if (received < ESTIMATE_MIN_BYTES || left <= 0) return null;
  return left / (received / (elapsed / MS_PER_SECOND));
}
