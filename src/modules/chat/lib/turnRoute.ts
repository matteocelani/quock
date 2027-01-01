// What one turn needs to know of the server that answers it, read once when the turn starts.

import type { QueryClient } from "@tanstack/react-query";
import type { ApiClient } from "@/lib/api/client";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import { isMac } from "@/lib/device/idiom";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { thinkFor } from "@/modules/chat/lib/thinkLevel";
import { fetchOllamaDetails, type OllamaModelDetails } from "@/modules/models/api/ollamaModels";
import { OLLAMA_DETAILS_STALE_TIME_MS } from "@/modules/models/constants";

export interface TurnNeeds {
  think: ThinkLevel | undefined;
  // The instructions the model was built with, for a turn that sends a system message of its own.
  instructions: string | null;
}

// Null when they cannot be read: the reply itself will say what is wrong, so nothing fails here.
async function readDetails(
  client: ApiClient,
  queryClient: QueryClient,
  model: string,
): Promise<OllamaModelDetails | null> {
  try {
    return await queryClient.fetchQuery({
      queryKey: queryKeys.ollamaDetails(model),
      queryFn: () => fetchOllamaDetails(client, model),
      staleTime: OLLAMA_DETAILS_STALE_TIME_MS,
    });
  } catch (err) {
    console.warn("turnRoute: could not read the model's details", err);
    return null;
  }
}

// `think` is the on or off of iOS and Android; the Mac asks with the chat's level, when the model has it.
export async function readTurnNeeds(
  client: ApiClient,
  queryClient: QueryClient,
  model: string,
  think: boolean | undefined,
  level: ThinkLevel | null | undefined,
): Promise<TurnNeeds> {
  if (!isMac() || isOnDeviceModelName(model)) return { think, instructions: null };
  const details = await readDetails(client, queryClient, model);
  return {
    think: thinkFor(level ?? null, details?.thinking ?? []) ?? undefined,
    instructions: details?.systemPrompt ?? null,
  };
}
