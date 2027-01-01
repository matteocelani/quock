// Picks who answers a request, from the model's name. Asked once when a turn starts and kept for all of it, so a chat
// reply, its tools and its title never change server halfway.

import React from "react";
import type { ApiClient } from "@/lib/api/client";
import { useApi } from "@/lib/contexts/ApiContext";
import { isMac } from "@/lib/device/idiom";
import { ollamaClient } from "@/lib/ollama/client";
import { assertCloudAllowed } from "@/lib/ollama/cloudAccess";
import { isCloudSpelledName } from "@/lib/ollama/modelNames";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

export type ResolveClient = (modelName: string) => ApiClient;

// On the Mac a name that is not a cloud one never reaches the signed client, whatever state Ollama is in.
export function resolveClient(cloud: ApiClient, modelName: string): ApiClient {
  if (!isMac()) return cloud;
  if (!isCloudSpelledName(modelName)) return ollamaClient();
  assertCloudAllowed();
  return useOllamaPrefsStore.getState().cloudBackend === "ollama" ? ollamaClient() : cloud;
}

export function useResolveClient(): ResolveClient {
  const { client } = useApi();
  return React.useCallback((modelName) => resolveClient(client, modelName), [client]);
}

// Who searches the web for a turn. A model on this Mac runs in Ollama, but unless Ollama was chosen for the cloud its
// searches are of Quock's own sign-in, never of an account Ollama happens to hold.
export function resolveWebClient(cloud: ApiClient, turn: ApiClient): ApiClient {
  return turn.backend === "ollama" && useOllamaPrefsStore.getState().cloudBackend !== "ollama" ? cloud : turn;
}

// True while the Mac's Ollama answers cloud models; false everywhere else.
export function useIsOllamaBackend(): boolean {
  const isChosen = useOllamaPrefsStore((s) => s.cloudBackend === "ollama");
  return isMac() && isChosen;
}
