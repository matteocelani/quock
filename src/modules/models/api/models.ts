import type { ApiClient } from "@/lib/api/client";
import { API_ROUTES } from "@/lib/api/config";

export interface CloudModel {
  name: string;
  description?: string;
  capabilities?: string[];
  // Set when the model came from the recommendations endpoint, which is the only source that ranks anything: `/api/tags`
  // answers in a different order on every call, so position alone cannot say whether the first row means anything.
  isRecommended?: boolean;
  // "pro" for a model only a paid plan can run; the recommendations endpoint is the one place that says so.
  requiredPlan?: string;
  // Tokens the model reads at once, when the recommendations say; `/api/show` answers it for every other model.
  contextLength?: number;
  // Runs on this phone through MLX instead of on ollama.com; `bytes` is what it occupies on disk.
  isOnDevice?: boolean;
  bytes?: number;
}
// Mirrors `getModelRecommendations` in `app/ui/app/src/api.ts:421`. Returns featured cloud models with description and inference-time metadata.
interface ModelRecommendationsResponse {
  recommendations?: {
    model?: string;
    description?: string;
    required_plan?: string;
    context_length?: number;
    max_output_tokens?: number;
    vram_bytes?: number;
  }[];
}

interface ShowResponse {
  capabilities?: string[];
  model_info?: Record<string, unknown>;
}

interface TagsResponse {
  models?: { name?: string; capabilities?: string[] }[];
}

// The models ollama.com actually serves. `details` comes back empty and `size` is 0, so the name is the main value.
// A model whose capabilities leave out `completion` cannot chat (a screen-reading model, an embedder) and is dropped;
// one that lists no capabilities at all stays, since nothing says it cannot.
export async function listCloudCatalogue(client: ApiClient): Promise<string[]> {
  const data = await client.json<TagsResponse>(API_ROUTES.cloudCatalogue);
  return (data.models ?? [])
    .filter((m) => !Array.isArray(m.capabilities) || m.capabilities.includes("completion"))
    .map((m) => m.name)
    .filter((n): n is string => typeof n === "string" && n.length > 0);
}

export async function listCloudModels(
  client: ApiClient,
): Promise<CloudModel[]> {
  const data = await client.json<ModelRecommendationsResponse>(
    API_ROUTES.cloudModels,
  );
  const raw = data.recommendations ?? [];
  return raw
    .map((m): CloudModel | null => {
      if (!m.model) return null;
      const result: CloudModel = { name: m.model };
      if (m.description !== undefined) result.description = m.description;
      if (m.required_plan !== undefined) result.requiredPlan = m.required_plan;
      if (m.context_length !== undefined && m.context_length > 0) result.contextLength = m.context_length;
      return result;
    })
    .filter((m): m is CloudModel => m !== null);
}

export interface ModelDetails {
  capabilities: readonly string[];
  // Tokens the model reads at once: `/api/show` names it `<architecture>.context_length` inside `model_info`.
  contextLength: number | null;
}

export async function fetchModelDetails(client: ApiClient, name: string): Promise<ModelDetails> {
  const data = await client.json<ShowResponse>(API_ROUTES.modelCapabilities, {
    method: "POST",
    body: JSON.stringify({ model: name }),
  });
  const entry = Object.entries(data.model_info ?? {}).find(([key]) => key.endsWith(".context_length"));
  const contextLength = typeof entry?.[1] === "number" && entry[1] > 0 ? entry[1] : null;
  return { capabilities: Array.isArray(data.capabilities) ? data.capabilities : [], contextLength };
}

export async function fetchModelCapabilities(
  client: ApiClient,
  name: string,
): Promise<string[]> {
  const data = await client.json<ShowResponse>(API_ROUTES.modelCapabilities, {
    method: "POST",
    body: JSON.stringify({ model: name }),
  });
  return Array.isArray(data.capabilities) ? data.capabilities : [];
}
// Free function so utilities/selectors without an ApiClient can still classify a model name.
export function isCloudModelName(name: string): boolean {
  // Matches the web app's `endsWith("cloud")` (covers both `-cloud` and bare `cloud`).
  return name.endsWith("cloud");
}

// One model, several spellings: the catalogue says `glm-5.2`, the recommendations `glm-5.2:cloud`, and pins saved
// earlier hold `-cloud`. Identity has to ignore the tag, or a stored choice resolves to nothing and resets itself.
export function normalizeModelName(name: string): string {
  return name.replace(/:cloud$/, "").replace(/-cloud$/, "");
}

// The catalogue decides WHAT exists; the recommendations decide what comes first and what carries a description. A
// merge rather than a swap, because with 19 names an arbitrary order is worse than a short list.
export function mergeCloudModels(
  recommended: readonly CloudModel[],
  catalogue: readonly string[],
): CloudModel[] {
  // No catalogue (network hiccup, endpoint gone): fall back to the featured cloud subset, which is what shipped before.
  if (catalogue.length === 0) {
    return recommended
      .filter((m) => isCloudModelName(m.name))
      .map((m) => ({ ...m, isRecommended: true }));
  }
  const described = new Map<string, string>();
  const recommendedByKey = new Map<string, CloudModel>();
  const featuredOrder: string[] = [];
  for (const rec of recommended) {
    // A local recommendation (no cloud tag, VRAM instead) can never run here, so it must not reach the picker.
    if (!isCloudModelName(rec.name)) continue;
    const key = normalizeModelName(rec.name);
    featuredOrder.push(key);
    recommendedByKey.set(key, rec);
    if (rec.description !== undefined) described.set(key, rec.description);
  }
  const byKey = new Map<string, string>();
  for (const name of catalogue) byKey.set(normalizeModelName(name), name);
  const ordered = [
    ...featuredOrder.filter((k) => byKey.has(k)),
    ...[...byKey.keys()].filter((k) => !featuredOrder.includes(k)),
  ];
  return ordered.map((key): CloudModel => {
    const name = byKey.get(key) ?? key;
    const description = described.get(key);
    const rec = recommendedByKey.get(key);
    return {
      name,
      ...(description === undefined ? {} : { description }),
      ...(rec?.requiredPlan === undefined ? {} : { requiredPlan: rec.requiredPlan }),
      ...(rec?.contextLength === undefined ? {} : { contextLength: rec.contextLength }),
      ...(featuredOrder.includes(key) ? { isRecommended: true } : {}),
    };
  });
}
