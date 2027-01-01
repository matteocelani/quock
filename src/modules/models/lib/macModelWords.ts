// The words of the Mac's model tables and of a model's details. Pure, so the copy can be tested.

import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import type { LoadedModel, OllamaModel, OllamaModelDetails } from "@/modules/models/api/ollamaModels";
import {
  DIGEST_SHOWN_CHARS,
  THINKING_CAPABILITY,
  TOOLS_CAPABILITY,
  VISION_CAPABILITY,
} from "@/modules/models/constants";
import type { UsageTier } from "@/modules/models/lib/catalog";
import { formatModelBytes } from "@/modules/models/lib/localModels";
import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";

const MINUTES_PER_HOUR = 60;
const LATEST = /:latest$/;
const UNITS = { "": 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 } as const;
const PARAMETERS = /^(\d+(?:\.\d+)?)\s*([KMBT]?)$/i;

// As the person typed it: Ollama adds ":latest" to a name without a tag. Nothing else is cut, because on the Mac
// "gemma4:12b" and "gemma4:12b-mlx" are two models and deleting one must not read as the other.
export function localModelLabel(name: string): string {
  return name.replace(LATEST, "");
}

// "Downloading qwen3:14b · 66%", or "2 downloads · 41%" for more, as far along as all of them together. Null while nothing
// moves; no figure before Ollama says how large it is.
export function downloadsLabel(pulls: readonly Pick<OllamaPull, "model" | "status" | "tally">[]): string | null {
  const moving = pulls.filter((pull) => pull.status === "running" || pull.status === "starting");
  const first = moving[0];
  if (first === undefined) return null;
  const words = moving.length === 1 ? `Downloading ${localModelLabel(first.model)}` : `${moving.length} downloads`;
  if (moving.every((pull) => pull.tally.fraction === null)) return words;
  const fraction = moving.reduce((sum, pull) => sum + (pull.tally.fraction ?? 0), 0) / moving.length;
  return `${words} · ${Math.round(fraction * 100)}%`;
}

// "4.0B" and "268.10M" as numbers, or null for what cannot be read as one.
export function parameterCount(size: string | null): number | null {
  const match = PARAMETERS.exec(size ?? "");
  if (match === null) return null;
  return Number(match[1]) * UNITS[(match[2] ?? "").toUpperCase() as keyof typeof UNITS];
}

// Billions to one decimal, millions whole. A size written some other way is shown as Ollama wrote it.
export function parametersLabel(size: string | null): string {
  const count = parameterCount(size);
  if (count === null) return size ?? "";
  const millions = Math.round(count / UNITS.M);
  return millions >= 1000 ? `${(count / UNITS.B).toFixed(1)}B` : `${millions}M`;
}

function stayLabel(expiresAt: number | null, now: number): string {
  if (expiresAt === null) return "Kept loaded";
  const minutes = Math.max(1, Math.ceil((expiresAt - now) / (MS_PER_SECOND * SECONDS_PER_MINUTE)));
  return minutes < MINUTES_PER_HOUR ? `${minutes} min left` : `${Math.round(minutes / MINUTES_PER_HOUR)} hr left`;
}

// "5.3 GB · 4 min left"
export function memoryLabel({ memoryBytes, expiresAt }: LoadedModel, now: number): string {
  return `${formatModelBytes(memoryBytes)} · ${stayLabel(expiresAt, now)}`;
}

// What the pointer finds on the figure: who computes, and how much the model holds.
export function memoryTooltip({ gpuShare, contextLength }: LoadedModel): string {
  const gpu = Math.round(gpuShare * 100);
  const share = gpu === 100 ? "All on the GPU" : `${gpu}% GPU, ${100 - gpu}% CPU`;
  return contextLength === null ? share : `${share}\nContext ${tokensLabel(contextLength)}`;
}

function tokensLabel(tokens: number): string {
  return `${new Intl.NumberFormat("en-US").format(tokens)} tokens`;
}

export function modelCountLabel(count: number): string {
  return `${count} ${count === 1 ? "model" : "models"}`;
}

// The foot bar's two ends; the trailing one is empty while nothing is in memory.
export function footLabels(models: readonly OllamaModel[], loaded: readonly LoadedModel[]): { disk: string; memory: string } {
  const disk = models.reduce((sum, m) => sum + m.bytes, 0);
  const memory = loaded.reduce((sum, m) => sum + m.memoryBytes, 0);
  return {
    disk: models.length === 0 ? modelCountLabel(0) : `${modelCountLabel(models.length)} · ${formatModelBytes(disk)}`,
    memory: loaded.length === 0 ? "" : `${loaded.length} in memory · ${formatModelBytes(memory)}`,
  };
}

const USAGE_WORDS: Readonly<Record<UsageTier, string>> = { 1: "Low", 2: "Medium", 3: "High", 4: "Extra High" };

export function usageWord(tier: UsageTier): string {
  return USAGE_WORDS[tier];
}

const CAPABILITY_WORDS: readonly (readonly [string, string])[] = [
  [VISION_CAPABILITY, "images"],
  ["audio", "audio"],
  [TOOLS_CAPABILITY, "tools"],
  [THINKING_CAPABILITY, "thinking"],
];

// "Images, audio, tools, thinking"; empty for a model that only chats.
export function capabilitiesLabel(capabilities: readonly string[]): string {
  const words = CAPABILITY_WORDS.filter(([key]) => capabilities.includes(key)).map(([, word]) => word);
  const text = words.join(", ");
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export interface ModelFact {
  label: string;
  value: string;
}

// What the details popover lists. The installed list answers most of it at once; `/api/show` adds the rest when it
// lands, and what neither knows is left out.
export function modelFacts(model: OllamaModel, details: OllamaModelDetails | undefined): ModelFact[] {
  const context = details?.contextLength ?? model.contextLength;
  const modified =
    model.modifiedAt === 0 ? "" : new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(model.modifiedAt);
  return [
    { label: "Capabilities", value: capabilitiesLabel(details?.capabilities ?? model.capabilities) },
    { label: "Context length", value: context === null ? "" : tokensLabel(context) },
    { label: "Family", value: model.family ?? "" },
    { label: "Format", value: (model.format ?? "").toUpperCase() },
    { label: "Digest", value: model.digest.replace(/^sha256:/, "").slice(0, DIGEST_SHOWN_CHARS) },
    { label: "Modified", value: modified },
    { label: "License", value: details?.licenseName ?? "" },
  ].filter((fact) => fact.value !== "");
}
