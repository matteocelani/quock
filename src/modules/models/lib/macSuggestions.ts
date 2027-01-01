// What the download sheet says of each model Ollama suggests: whether it is here, and whether this Mac can hold it.

import { BYTES_PER_GB, DECIMAL_BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import { withTag } from "@/lib/ollama/modelNames";
import type { OllamaSuggestion } from "@/modules/models/api/ollamaModels";

export interface SuggestionRow {
  model: string;
  description: string | null;
  // "installed" cannot be chosen; "tooLarge" still can, because the person decides.
  fit: "installed" | "fits" | "tooLarge";
  // Empty when Ollama does not say how much memory it takes.
  fact: string;
}

// Ollama counts what a model needs in thousands; Apple sells a Mac's memory in 1024s.
function needed(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / DECIMAL_BYTES_PER_GB))} GB`;
}

function macMemory(bytes: number): string {
  return `${Math.round(bytes / BYTES_PER_GB)} GB`;
}

// `macBytes` is null where the Mac's memory could not be read: nothing is called too large then.
export function suggestionRows(
  suggestions: readonly OllamaSuggestion[],
  installed: readonly string[],
  macBytes: number | null,
): SuggestionRow[] {
  const here = new Set(installed.map(withTag));
  return suggestions.map(({ model, description, memoryBytes }): SuggestionRow => {
    if (here.has(withTag(model))) return { model, description, fit: "installed", fact: "On This Mac" };
    if (memoryBytes === null) return { model, description, fit: "fits", fact: "" };
    if (macBytes !== null && memoryBytes > macBytes) {
      const fact = `Needs ${needed(memoryBytes)}. This Mac has ${macMemory(macBytes)}.`;
      return { model, description, fit: "tooLarge", fact };
    }
    return { model, description, fit: "fits", fact: `About ${needed(memoryBytes)} of memory` };
  });
}
