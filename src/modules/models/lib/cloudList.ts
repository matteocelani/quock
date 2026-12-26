// What the Cloud tab shows, as plain data: each model's facts, the filter chips, the model in use and its two lists.
// Pure on purpose, so the order and the counts can be tested without a screen.

import { normalizeModelName, type CloudModel } from "@/modules/models/api/models";
import {
  catalogModel,
  modelSummary,
  modelPopularRank,
  providerOf,
  type Provider,
  type UsageTier,
} from "@/modules/models/lib/catalog";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { splitModelName } from "@/modules/models/lib/localModels";
import { VISION_CAPABILITY } from "@/modules/models/constants";

export type CloudFilter = "vision" | "context" | "usage";
export const CLOUD_FILTERS = ["vision", "context", "usage"] as const satisfies readonly CloudFilter[];

// "1M context" means a window of a million tokens or more; "Lower usage" the two lower steps of the meter.
export const LONG_CONTEXT_TOKENS = 1_000_000;
export const LOWER_USAGE_MAX_TIER: UsageTier = 2;
const BINARY_UNIT = 1024;
const DECIMAL_UNIT = 1000;

export interface ModelDetailsLike {
  capabilities: readonly string[];
  contextLength: number | null;
}

export interface CloudEntry {
  model: CloudModel;
  family: string;
  tag: string;
  provider: Provider | null;
  hasVision: boolean;
  isThinking: boolean;
  // Tokens: what `/api/show` says, else the recommendations, else the bundled file.
  context: number | null;
  usage: UsageTier | null;
  isPro: boolean;
  summary: string | undefined;
}

export function describeCloudModel(model: CloudModel, details: ModelDetailsLike | undefined): CloudEntry {
  const { family, tag } = splitModelName(model.name);
  const capabilities = details?.capabilities ?? model.capabilities ?? [];
  return {
    model,
    family,
    tag,
    provider: providerOf(model.name),
    hasVision: capabilities.includes(VISION_CAPABILITY),
    isThinking: capabilities.includes("thinking"),
    context: details?.contextLength ?? model.contextLength ?? catalogModel(model.name)?.context ?? null,
    usage: catalogModel(model.name)?.usage ?? null,
    isPro: model.requiredPlan === "pro",
    summary: modelSummary(model.name) ?? model.description,
  };
}

// "1M", "256K", "128K": binary windows (a multiple of 1024) read in 1024s, as ollama.com prints them; anything else in 1000s.
export function formatContext(tokens: number): string {
  const isBinary = tokens % BINARY_UNIT === 0;
  const unit = isBinary ? BINARY_UNIT : DECIMAL_UNIT;
  const thousands = tokens / unit;
  if (thousands < unit) return `${Math.round(thousands)}K`;
  const millions = thousands / unit;
  return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
}

export function isFilterMatch(entry: CloudEntry, filter: CloudFilter): boolean {
  if (filter === "vision") return entry.hasVision;
  if (filter === "context") return entry.context !== null && entry.context >= LONG_CONTEXT_TOKENS;
  return entry.usage !== null && entry.usage <= LOWER_USAGE_MAX_TIER;
}

export function filterCounts(entries: readonly CloudEntry[]): Record<CloudFilter, number> {
  return {
    vision: entries.filter((e) => isFilterMatch(e, "vision")).length,
    context: entries.filter((e) => isFilterMatch(e, "context")).length,
    usage: entries.filter((e) => isFilterMatch(e, "usage")).length,
  };
}

export function isQueryMatch(name: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || name.toLowerCase().includes(needle);
}

export interface NameSegment {
  text: string;
  isMatch: boolean;
}
// The name cut where the search words match, so the matching part can be set heavier.
export function highlightName(name: string, query: string): NameSegment[] {
  const needle = query.trim().toLowerCase();
  const at = needle === "" ? -1 : name.toLowerCase().indexOf(needle);
  if (at < 0) return [{ text: name, isMatch: false }];
  return [
    { text: name.slice(0, at), isMatch: false },
    { text: name.slice(at, at + needle.length), isMatch: true },
    { text: name.slice(at + needle.length), isMatch: false },
  ].filter((s) => s.text !== "");
}

export interface CloudList {
  // Everything the endpoints returned, in the order the model list uses; the chips count over this.
  all: CloudEntry[];
  // The model in use, its own row on top whenever it matches the filters and the search; it is in neither list below.
  inUse: CloudEntry | null;
  suggested: CloudEntry[];
  // Every other model, in ollama.com's Popular order: the More models section.
  more: CloudEntry[];
  // What the filters and the search leave, suggested first: the flat list a search shows.
  matches: CloudEntry[];
}

interface BuildCloudListInput {
  models: readonly CloudModel[];
  details: ReadonlyMap<string, ModelDetailsLike>;
  filters: readonly CloudFilter[];
  query: string;
  inUseName?: string;
}

// Suggested keeps Ollama's order, the rest ollama.com's Popular order (unranked last). The model in use is never repeated
// under its own row, so no row needs a check; a filter or a search keeps that row only while the model in use matches.
export function buildCloudList({ models, details, filters, query, inUseName }: BuildCloudListInput): CloudList {
  const all = models.map((m) => describeCloudModel(m, details.get(m.name)));
  const kept = all.filter((e) => filters.every((f) => isFilterMatch(e, f)) && isQueryMatch(e.model.name, query));
  // A local model in use leaves its cloud twin, whose bare name is the same, an ordinary row.
  const inUseKey =
    inUseName === undefined || isOnDeviceModelName(inUseName)
      ? undefined
      : normalizeModelName(inUseName);
  const inUse = kept.find((e) => normalizeModelName(e.model.name) === inUseKey) ?? null;
  const listed = kept.filter((e) => e !== inUse);
  const suggested = listed.filter((e) => e.model.isRecommended === true);
  const rest = listed
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.model.isRecommended !== true);
  rest.sort((a, b) => {
    const left = modelPopularRank(a.entry.model.name) ?? Number.MAX_SAFE_INTEGER;
    const right = modelPopularRank(b.entry.model.name) ?? Number.MAX_SAFE_INTEGER;
    return left - right || a.index - b.index;
  });
  const more = rest.map(({ entry }) => entry);
  return { all, inUse, suggested, more, matches: inUse === null ? [...suggested, ...more] : [inUse, ...suggested, ...more] };
}
