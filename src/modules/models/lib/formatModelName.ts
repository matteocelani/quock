// Drop the Ollama `:cloud` / `-cloud` suffix from the wire-level model name so the UI shows "kimi-k2.6" instead of "kimi-k2.6:cloud" and "qwen3-vl:235b" instead of "qwen3-vl:235b-cloud". On Quock everything runs cloud, so the suffix is noise. The wire-level name (passed to `/api/chat`) is left untouched by callers — this is a display-only transform.

import { splitModelName } from "@/modules/models/lib/localModels";

// Delegates so the label a user reads and the name identity compares on can never disagree about what the tag is.
// An on-device build also drops its `-mlx` suffix, as the picker names it ("qwen3.5:2b", not "qwen3.5:2b-mlx").
export function formatModelName(name: string): string {
  const { family, tag } = splitModelName(name);
  return tag === "" ? family : `${family}:${tag}`;
}
