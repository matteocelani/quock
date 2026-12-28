// The file bundled in the app (data/catalog.json, built from ollama.com by scripts/build-model-catalog.mjs): what the
// live API does not say about a model. A model it has never heard of simply shows fewer facts.

import catalogJson from "@/modules/models/data/catalog.json";
import providersJson from "@/modules/models/data/providers.json";
import { normalizeModelName } from "@/modules/models/api/models";

export type UsageTier = 1 | 2 | 3 | 4;

export interface CatalogModel {
  provider: string | null;
  // One line for a row, one sentence for the "in use" card, and the line a Local family card carries.
  summary: string;
  description: string;
  localSummary?: string;
  // Copy that belongs to one tag only ("20b", "1017"), over the model's own.
  variants?: Record<string, string>;
  usage: UsageTier | null;
  context: number | null;
  pulls: number | null;
  // Position in ollama.com's Popular order, 0 first; null for a model that is not on its cloud list.
  popularRank: number | null;
  sizes: string[];
  isCloud: boolean;
  isLocal: boolean;
}

export interface Provider {
  id: string;
  label: string;
  logo: string | null;
  // Letters on the tile of a provider with no logo of its own.
  monogram?: string;
  prefixes: string[];
}

interface CatalogFile {
  models: Record<string, CatalogModel>;
}
const catalog = catalogJson as unknown as CatalogFile;
const providers: readonly Provider[] = (providersJson as { providers: Provider[] }).providers;
// Models named after the one they were built on, by someone else: the maker's id, null for one the app has no name for.
const derivatives = new Map<string, string | null>(Object.entries(providersJson.derivatives));
// Compiled once: a search of the library asks for the maker of every family at each letter.
const makerPatterns = providers.map((provider) => ({
  provider,
  pattern: new RegExp(`^(?:${provider.prefixes.join("|")})(?:$|[-\\d._])`),
}));

// "gpt-oss:120b" and "glm-5.3:cloud" are both the model their name before the colon says.
function familyOf(name: string): { family: string; tag: string } {
  const bare = normalizeModelName(name);
  const colon = bare.indexOf(":");
  return colon < 0 ? { family: bare, tag: "" } : { family: bare.slice(0, colon), tag: bare.slice(colon + 1) };
}

export function catalogModel(name: string): CatalogModel | undefined {
  return catalog.models[familyOf(name).family];
}

export function catalogFamilies(): readonly string[] {
  return Object.keys(catalog.models);
}

// The row's second line: a tag's own line when there is one, else the model's.
export function modelSummary(name: string): string | undefined {
  const entry = catalogModel(name);
  if (!entry) return undefined;
  const { tag } = familyOf(name);
  return entry.variants?.[tag] ?? entry.summary;
}

export function modelPopularRank(name: string): number | null {
  return catalogModel(name)?.popularRank ?? null;
}

export function providerById(id: string): Provider | undefined {
  return providers.find((p) => p.id === id);
}

// By what the catalog says, else by the name's first word ("glm-5.4" is Z.ai's before any release note says so).
export function providerOf(name: string): Provider | null {
  const known = catalogModel(name)?.provider;
  if (known) return providerById(known) ?? null;
  const { family } = familyOf(name);
  const lower = family.toLowerCase();
  const derivedBy = derivatives.get(lower);
  if (derivedBy !== undefined) return derivedBy === null ? null : (providerById(derivedBy) ?? null);
  return makerPatterns.find(({ pattern }) => pattern.test(lower))?.provider ?? null;
}

// The mark of a model that may have no known maker: its first letter then, as a maker without a logo has a monogram.
export function makerOf(name: string): Provider {
  const letter = name.slice(0, 1).toUpperCase();
  return (
    providerOf(name) ?? { id: name, label: name, logo: null, monogram: letter, prefixes: [] }
  );
}

const USAGE_LABELS: Record<UsageTier, string> = {
  1: "Low usage",
  2: "Medium usage",
  3: "High usage",
  4: "Extra High usage",
};
export function usageLabel(tier: UsageTier): string {
  return USAGE_LABELS[tier];
}
