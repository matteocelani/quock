// The models of the Ollama on this Mac: what is installed, what is in memory, what each can do. Every field may be
// missing, since an older Ollama leaves out what it does not know.

import type { ApiClient } from "@/lib/api/client";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import { isCloudSpelledName } from "@/lib/ollama/modelNames";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import type { CloudModel, ModelDetails } from "@/modules/models/api/models";
import { COMPLETION_CAPABILITY, KEPT_LOADED_MIN_MS } from "@/modules/models/constants";

export interface OllamaModel extends OnDeviceModelInfo {
  digest: string;
  // Epoch ms; 0 when Ollama did not say.
  modifiedAt: number;
  format: string | null;
  family: string | null;
  parameterSize: string | null;
  quantization: string | null;
  contextLength: number | null;
}

export interface LoadedModel {
  model: string;
  // Memory in use with the context, not the size on disk.
  memoryBytes: number;
  // 0 to 1; the rest runs on the CPU.
  gpuShare: number;
  contextLength: number | null;
  // Epoch ms Ollama unloads it, or null while it is kept loaded for good.
  expiresAt: number | null;
}

export interface OllamaModelDetails extends ModelDetails {
  // The levels the model accepts: `false` is off, `true` is on, a word is how hard. Empty when it cannot think.
  thinking: readonly ThinkLevel[];
  // The instructions the model was built with. A system message of ours replaces them, so it has to carry them on.
  systemPrompt: string | null;
  // What Ollama gives the model on this Mac, which may be less than `contextLength`.
  servedContextLength: number | null;
  licenseName: string | null;
}

export interface OllamaSuggestion {
  model: string;
  description: string | null;
  memoryBytes: number | null;
}

export interface OllamaSuggestions {
  local: OllamaSuggestion[];
  cloud: CloudModel[];
}

type Json = Record<string, unknown>;

function asJson(value: unknown): Json {
  return typeof value === "object" && value !== null ? (value as Json) : {};
}

function asList(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(asJson) : [];
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function asCount(value: unknown): number | null {
  return typeof value === "number" && value > 0 ? value : null;
}

function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

// Go writes nanoseconds, which not every engine's Date reads.
function asTime(value: unknown): number {
  const text = asText(value)?.replace(/(\.\d{3})\d+/, "$1");
  const time = text === undefined ? Number.NaN : Date.parse(text);
  return Number.isNaN(time) ? 0 : time;
}

// Newest first. Left out: stubs of cloud models, which the cloud's own list shows, and models that cannot chat. One
// that lists no capabilities stays, since nothing says it cannot.
export function parseInstalledModels(body: unknown): OllamaModel[] {
  return asList(asJson(body).models)
    .filter((m) => asText(m.name) !== null && asText(m.remote_host) === null && !isCloudSpelledName(String(m.name)))
    .filter((m) => !Array.isArray(m.capabilities) || m.capabilities.includes(COMPLETION_CAPABILITY))
    .map((m): OllamaModel => {
      const details = asJson(m.details);
      return {
        model: String(m.name),
        bytes: asCount(m.size) ?? 0,
        capabilities: Array.isArray(m.capabilities) ? asStrings(m.capabilities) : [COMPLETION_CAPABILITY],
        digest: asText(m.digest) ?? "",
        modifiedAt: asTime(m.modified_at),
        format: asText(details.format),
        family: asText(details.family),
        parameterSize: asText(details.parameter_size),
        quantization: asText(details.quantization_level),
        contextLength: asCount(details.context_length),
      };
    })
    .sort((a, b) => b.modifiedAt - a.modifiedAt);
}

export async function listInstalledModels(client: ApiClient): Promise<OllamaModel[]> {
  return parseInstalledModels(await client.json(OLLAMA_ROUTES.installed));
}

export function parseLoadedModels(body: unknown, now: number): LoadedModel[] {
  return asList(asJson(body).models)
    .filter((m) => asText(m.name) !== null)
    .map((m): LoadedModel => {
      const memoryBytes = asCount(m.size) ?? 0;
      const expiresAt = asTime(m.expires_at);
      const gpuShare = memoryBytes === 0 ? 0 : Math.min(1, (asCount(m.size_vram) ?? 0) / memoryBytes);
      return {
        model: String(m.name),
        memoryBytes,
        gpuShare,
        contextLength: asCount(m.context_length),
        expiresAt: expiresAt === 0 || expiresAt - now > KEPT_LOADED_MIN_MS ? null : expiresAt,
      };
    });
}

export async function listLoadedModels(client: ApiClient, signal?: AbortSignal): Promise<LoadedModel[]> {
  return parseLoadedModels(await client.json(OLLAMA_ROUTES.loaded, { signal }), Date.now());
}

// The first line of a licence is its name; the whole text runs to pages.
function licenseNameOf(body: Json): string | null {
  const text = asText(body.license) ?? asStrings(body.license)[0];
  const line = text?.split("\n").find((l) => l.trim() !== "");
  return line?.trim() ?? null;
}

// The reply also holds the Modelfile, with paths of this Mac; only what is listed here is kept.
export function parseOllamaDetails(raw: unknown): OllamaModelDetails {
  const body = asJson(raw);
  const values = asJson(body.thinking).values;
  const context = Object.entries(asJson(body.model_info)).find(([key]) => key.endsWith(".context_length"));
  return {
    capabilities: asStrings(body.capabilities),
    contextLength: asCount(context?.[1]),
    thinking: Array.isArray(values)
      ? values.filter((v): v is ThinkLevel => typeof v === "boolean" || (typeof v === "string" && v !== ""))
      : [],
    systemPrompt: asText(body.system),
    servedContextLength: asCount(body.serving_context_length),
    licenseName: licenseNameOf(body),
  };
}

export async function fetchOllamaDetails(client: ApiClient, model: string): Promise<OllamaModelDetails> {
  return parseOllamaDetails(
    await client.json(OLLAMA_ROUTES.details, { method: "POST", body: JSON.stringify({ model }) }),
  );
}

// Ends the model's stay in memory; a reply being written keeps it there until it is done.
export async function unloadModel(client: ApiClient, model: string): Promise<void> {
  const body = JSON.stringify({ model, messages: [], keep_alive: 0, stream: false });
  await client.json(OLLAMA_ROUTES.chat, { method: "POST", body });
}

// Removes it from Ollama, so from every app that uses Ollama.
export async function deleteModel(client: ApiClient, model: string): Promise<void> {
  await client.fetch(OLLAMA_ROUTES.remove, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model }),
  });
}

export function parseSuggestions(body: unknown): OllamaSuggestions {
  const entries = asList(asJson(body).recommendations).filter((m) => asText(m.model) !== null);
  const isCloud = (m: Json): boolean => isCloudSpelledName(String(m.model));
  return {
    local: entries
      .filter((m) => !isCloud(m))
      .map((m) => ({
        model: String(m.model),
        description: asText(m.description),
        memoryBytes: asCount(m.vram_bytes),
      })),
    cloud: entries.filter(isCloud).map((m): CloudModel => {
      const contextLength = asCount(m.context_length) ?? undefined;
      const description = asText(m.description) ?? undefined;
      const requiredPlan = asText(m.required_plan) ?? undefined;
      return { name: String(m.model), description, requiredPlan, contextLength };
    }),
  };
}

export async function listSuggestions(client: ApiClient): Promise<OllamaSuggestions> {
  return parseSuggestions(await client.json(OLLAMA_ROUTES.recommendations));
}
