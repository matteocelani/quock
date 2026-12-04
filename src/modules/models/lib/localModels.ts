// Pure helpers behind the picker's Local tab: families of sizes, download wording and error kinds.

import { Platform } from "react-native";
import { normalizeModelName } from "@/modules/models/api/models";

export interface ModelNameParts {
  family: string;
  // The pinned variant after the colon ("31b", "e2b"), without the on-device build suffix. Empty when there is none.
  tag: string;
}

// "qwen3.5:2b-mlx-bf16" reads "qwen3.5" + "2b"; "gemma4:31b" reads "gemma4" + "31b".
export function splitModelName(name: string): ModelNameParts {
  const bare = normalizeModelName(name);
  const colon = bare.indexOf(":");
  if (colon < 0) return { family: bare, tag: "" };
  return {
    family: bare.slice(0, colon),
    tag: bare.slice(colon + 1).replace(/-mlx(-bf16)?$/, ""),
  };
}

export interface LocalSize {
  model: string;
  // The tag shown on the chip ("0.8b"); falls back to the family when a model has none.
  label: string;
  bytes: number;
}
export interface LocalFamily {
  family: string;
  sizes: LocalSize[];
}

// One card per family, smallest size first, families in the order of their first model.
export function groupLocalModels(
  models: readonly { name: string; bytes?: number }[],
): LocalFamily[] {
  const families = new Map<string, LocalFamily>();
  for (const m of models) {
    const { family, tag } = splitModelName(m.name);
    const entry = families.get(family) ?? { family, sizes: [] };
    entry.sizes.push({ model: m.name, label: tag || family, bytes: m.bytes ?? 0 });
    families.set(family, entry);
  }
  return [...families.values()].map((f) => ({
    ...f,
    sizes: [...f.sizes].sort((a, b) => a.bytes - b.bytes),
  }));
}

const GB = 1024 ** 3;
const MB = 1024 ** 2;
// One decimal in GB down to a tenth of one, as the design writes model sizes ("3.9 GB", "0.7 GB"); MB below that.
export function formatModelBytes(bytes: number): string {
  if (bytes >= GB / 10) return `${(bytes / GB).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / MB))} MB`;
}

export type DownloadErrorKind = "storage" | "damaged" | "other";

// The native stores word these failures themselves (iOS LocalModelStore, Android ModelStore); the text is all that
// crosses the bridge.
export function classifyDownloadError(message: string | undefined): DownloadErrorKind {
  if (!message) return "other";
  if (/free storage|not enough storage/i.test(message)) return "storage";
  if (/damaged|corrupt/i.test(message)) return "damaged";
  return "other";
}

export function downloadPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((completed / total) * 100));
}

// "4.3 of 10.2 GB" — one unit when both sides share it, as the design draws it.
export function formatProgressBytes(completed: number, total: number): string {
  const done = formatModelBytes(completed);
  const all = formatModelBytes(total);
  const unit = all.split(" ")[1];
  return done.endsWith(` ${unit ?? ""}`) ? `${done.split(" ")[0]} of ${all}` : `${done} of ${all}`;
}

// Quock compacts an Apple build to about 40% of its download at install; Android runs the GGUF as published.
const INSTALL_RATIO = 0.4;
export function installedSizeEstimate(downloadBytes: number, isCompacted: boolean): number {
  return isCompacted ? Math.round(downloadBytes * INSTALL_RATIO) : downloadBytes;
}

// "7 of 24 models" under the filter chips while any is on.
export function formatFilterSummary(shown: number, total: number): string {
  return `${shown} of ${total} models`;
}

// How the device is called in the copy: iPhone or iPad, as the iPhone and iPad frames say; an Android build says phone.
export const DEVICE_NOUN = Platform.OS === "ios" ? (Platform.isPad ? "iPad" : "iPhone") : "phone";

// What the picker says when a search or the filters leave nothing: names the cause, so the user knows what to undo.
export function describeNoMatches(query: string, filterLabels: readonly string[], isEverywhere: boolean): string {
  const needle = query.trim();
  if (isEverywhere) return `Nothing on this ${DEVICE_NOUN} or on Ollama Cloud\nis named “${needle}”.`;
  const filters = filterLabels.join(" and ");
  if (needle && filters) return `No model named “${needle}”\nmatches ${filters}.`;
  if (needle) return `No model is named “${needle}”.`;
  if (filters) return `No cloud model matches ${filters}.`;
  return "Nothing to show.";
}
