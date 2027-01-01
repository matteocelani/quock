// Drop the Ollama `:cloud` / `-cloud` suffix from the wire-level model name so the UI shows "kimi-k2.6" instead of "kimi-k2.6:cloud" and "qwen3-vl:235b" instead of "qwen3-vl:235b-cloud". The suffix is noise in a label. The wire-level name (passed to `/api/chat`) is left untouched by callers — this is a display-only transform.

import { APPLE_INTELLIGENCE_LABEL, isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { isMac } from "@/lib/device/idiom";
import { normalizeModelName } from "@/modules/models/api/models";
import { splitModelName } from "@/modules/models/lib/localModels";
import { localModelLabel } from "@/modules/models/lib/macModelWords";

// Display only: the cloud suffix goes as identity drops it, and an on-device build also loses its `-mlx` suffix
// ("qwen3.5:2b", not "qwen3.5:2b-mlx"). Never compare on this label; identity is normalizeModelName.
export function formatModelName(name: string): string {
  if (isAppleIntelligenceModel(name)) return APPLE_INTELLIGENCE_LABEL;
  // Ollama on the Mac can hold both builds of one model, and they are not the same choice.
  if (isMac()) return localModelLabel(normalizeModelName(name));
  const { family, tag } = splitModelName(name);
  return tag === "" ? family : `${family}:${tag}`;
}
