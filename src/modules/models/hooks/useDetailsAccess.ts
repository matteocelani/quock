// One `/api/show` per model, whoever asks: the composer about one, the picker about all. Who answers depends on where
// the model runs, which on the Mac its name says.

import type { ApiClient } from "@/lib/api/client";
import { useApi } from "@/lib/contexts/ApiContext";
import { isMac } from "@/lib/device/idiom";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { resolveClient } from "@/lib/ollama/resolveClient";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useIsCloudOpen } from "@/modules/auth/hooks/useOllamaAccount";
import { fetchModelDetails, type ModelDetails } from "@/modules/models/api/models";
import { fetchOllamaDetails } from "@/modules/models/api/ollamaModels";
import { MODEL_CAPABILITIES_STALE_TIME_MS, OLLAMA_DETAILS_STALE_TIME_MS } from "@/modules/models/constants";

export interface DetailsAccess {
  client: ApiClient;
  isAuthenticated: boolean;
  isCloudOpen: boolean;
  isOllamaRunning: boolean;
}

export function useDetailsAccess(): DetailsAccess {
  const { client } = useApi();
  const { user } = useAuth();
  const isCloudOpen = useIsCloudOpen();
  const isOllamaRunning = useOllamaStore((s) => s.phase === "running");
  return { client, isAuthenticated: user !== null, isCloudOpen, isOllamaRunning };
}

export interface ModelDetailsQuery {
  queryKey: readonly unknown[];
  fetch: () => Promise<ModelDetails>;
  enabled: boolean;
  staleTime: number;
}

export function modelDetailsQuery(name: string, access: DetailsAccess): ModelDetailsQuery {
  const { client, isAuthenticated, isCloudOpen, isOllamaRunning } = access;
  if (!isMac()) {
    return {
      queryKey: queryKeys.modelDetails(name),
      fetch: () => fetchModelDetails(client, name),
      enabled: name !== "" && isAuthenticated && !isOnDeviceModelName(name),
      staleTime: MODEL_CAPABILITIES_STALE_TIME_MS,
    };
  }
  const isLocal = isLocalModelName(name);
  return {
    queryKey: queryKeys.ollamaDetails(name),
    fetch: () => fetchOllamaDetails(resolveClient(client, name), name),
    enabled: name !== "" && !isOnDeviceModelName(name) && (isLocal ? isOllamaRunning : isCloudOpen),
    // Another app can rebuild a local model under the same name; a published cloud one does not change.
    staleTime: isLocal ? OLLAMA_DETAILS_STALE_TIME_MS : MODEL_CAPABILITIES_STALE_TIME_MS,
  };
}
