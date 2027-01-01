// How the first run ends: the model to keep for the chats that follow, and what opens.

import { isOllamaLocalModelName } from "@/lib/ollama/modelNames";
import type { FoundFacts } from "@/components/mac/onboarding/findings";

export interface ArrivalInput {
  // What `useArrivalModel` chose, by name.
  modelName: string | null;
  // The cloud was just agreed to, and its models are listed only from now on.
  isCloudComing: boolean;
  isOllamaHere: boolean;
}

// The name to store, or null while a better one may still be listed: the default follows the same order until then, and
// storing the last resort now would keep it for good.
export function modelToKeep({ modelName, isCloudComing, isOllamaHere }: ArrivalInput): string | null {
  if (modelName === null || isOllamaLocalModelName(modelName)) return modelName;
  return isCloudComing || isOllamaHere ? null : modelName;
}

// An Ollama with no models and nothing else to answer: the models come before the first chat.
export function arrivesAtModels({ ollama, modelCount, account, apple }: FoundFacts, hasCloud: boolean): boolean {
  const isCloudReady = hasCloud && account === "signedIn";
  return ollama === "running" && modelCount === 0 && apple !== "available" && !isCloudReady;
}
