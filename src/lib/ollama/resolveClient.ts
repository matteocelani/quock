// Picks who answers a request, from the model's name. Asked once when a turn starts and kept for all of it, so a chat
// reply, its tools and its title never change server halfway.

import React from "react";
import type { ApiClient } from "@/lib/api/client";
import { OllamaError } from "@/lib/api/errors";
import { useApi } from "@/lib/contexts/ApiContext";
import { isMac } from "@/lib/device/idiom";
import { ollamaClient } from "@/lib/ollama/client";
import { isCloudSpelledName } from "@/lib/ollama/modelNames";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

export type ResolveClient = (modelName: string) => ApiClient;

// On the Mac a name that is not a cloud one never reaches the signed client, whatever state Ollama is in.
export function resolveClient(cloud: ApiClient, modelName: string): ApiClient {
  if (!isMac()) return cloud;
  if (!isCloudSpelledName(modelName)) return ollamaClient();
  if (useOllamaPrefsStore.getState().cloudBackend !== "ollama") return cloud;
  const { isCloudOff, accountStatus } = useOllamaStore.getState();
  if (isCloudOff) throw new OllamaError("cloudOff");
  if (accountStatus === "differs") throw new OllamaError("accountChanged");
  return ollamaClient();
}

export function useResolveClient(): ResolveClient {
  const { client } = useApi();
  return React.useCallback((modelName) => resolveClient(client, modelName), [client]);
}

// True while the Mac's Ollama answers cloud models; false everywhere else.
export function useIsOllamaBackend(): boolean {
  const isChosen = useOllamaPrefsStore((s) => s.cloudBackend === "ollama");
  return isMac() && isChosen;
}
