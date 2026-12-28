// The last model list ollama.com answered, kept so a launch, or a launch offline, knows the chosen model before the network does.

import { mmkvStorage } from "@/lib/stores/mmkv-storage";
import type { CloudModel } from "@/modules/models/api/models";

const KNOWN_CLOUD_MODELS_KEY = "quock.cloudModels";

function isCloudModel(value: unknown): value is CloudModel {
  return typeof value === "object" && value !== null && "name" in value && typeof value.name === "string";
}

// Undefined when nothing usable is stored, which leaves the list loading as on a first launch.
export function readKnownCloudModels(): CloudModel[] | undefined {
  const stored = mmkvStorage.getItem(KNOWN_CLOUD_MODELS_KEY);
  if (typeof stored !== "string") return undefined;
  try {
    const models: unknown = JSON.parse(stored);
    return Array.isArray(models) && models.length > 0 && models.every(isCloudModel) ? models : undefined;
  } catch (err) {
    console.warn("readKnownCloudModels: unreadable list, waiting for the server", err);
    return undefined;
  }
}

export function writeKnownCloudModels(models: readonly CloudModel[]): void {
  // An empty answer is a failure in disguise: it must not erase a list that worked.
  if (models.length > 0) mmkvStorage.setItem(KNOWN_CLOUD_MODELS_KEY, JSON.stringify(models));
}
