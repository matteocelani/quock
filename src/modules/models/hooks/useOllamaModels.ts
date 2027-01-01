// The models of the Ollama on this Mac, for its Models window. Nothing here asks anything off the Mac or while Ollama
// does not answer; the last answer stays on screen when it stops.

import React from "react";
import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { onAppReturn } from "@/lib/device/appFront";
import { isMac } from "@/lib/device/idiom";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { ollamaClient } from "@/lib/ollama/client";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import {
  deleteModel,
  listInstalledModels,
  listLoadedModels,
  listSuggestions,
  type LoadedModel,
  type OllamaModel,
  type OllamaModelDetails,
  type OllamaSuggestions,
  unloadModel,
} from "@/modules/models/api/ollamaModels";
import {
  CLOUD_MODELS_STALE_TIME_MS,
  LOADED_MODELS_POLL_MS,
  MODEL_CAPABILITIES_RETRY,
  OLLAMA_MODELS_STALE_TIME_MS,
} from "@/modules/models/constants";
import { modelDetailsQuery, useDetailsAccess } from "@/modules/models/hooks/useDetailsAccess";

function useIsAnswering(): boolean {
  const isRunning = useOllamaStore((s) => s.phase === "running");
  return isMac() && isRunning;
}

// Installed models that can chat, newest first.
export function useListOllamaModels(): UseQueryResult<OllamaModel[], Error> {
  return useQuery<OllamaModel[], Error>({
    queryKey: queryKeys.ollamaInstalled(),
    queryFn: () => listInstalledModels(ollamaClient()),
    enabled: useIsAnswering(),
    // Another app or a terminal can add and remove models, so a view that opens asks again.
    staleTime: OLLAMA_MODELS_STALE_TIME_MS,
  });
}

// How long until Ollama lets go of one of them, when it is worth asking again.
export function msUntilUnload(loaded: readonly LoadedModel[] | undefined, now: number): number | false {
  const ends = (loaded ?? []).flatMap(({ expiresAt }) => (expiresAt === null ? [] : [expiresAt]));
  return ends.length === 0 ? false : Math.max(Math.min(...ends) - now, LOADED_MODELS_POLL_MS);
}

// Models in memory. `isWatching` asks again every few seconds, for a view that shows the figures.
export function useListLoadedModels(isWatching = false): UseQueryResult<LoadedModel[], Error> {
  const isAnswering = useIsAnswering();
  return useQuery<LoadedModel[], Error>({
    queryKey: queryKeys.ollamaLoaded(),
    queryFn: ({ signal }) => listLoadedModels(ollamaClient(), signal),
    enabled: isAnswering,
    staleTime: LOADED_MODELS_POLL_MS,
    refetchInterval: ({ state }) => {
      if (!isAnswering) return false;
      return isWatching ? LOADED_MODELS_POLL_MS : msUntilUnload(state.data, Date.now());
    },
  });
}

// A terminal or Ollama's own app can change both lists while Quock is behind them. For the Mac shell and its first run.
export function useRefreshModelsOnReturn(): void {
  const queryClient = useQueryClient();
  React.useEffect(
    () =>
      onAppReturn(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.ollamaInstalled() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.ollamaLoaded() });
      }),
    [queryClient],
  );
}

// A reply loads its model, and nothing else says so. `replyCount` is how many local replies are running.
export function useRefreshLoadedAfterReply(replyCount: number): void {
  const queryClient = useQueryClient();
  const before = React.useRef(replyCount);
  React.useEffect(() => {
    const hasEnded = replyCount < before.current;
    before.current = replyCount;
    if (hasEnded) void queryClient.invalidateQueries({ queryKey: queryKeys.ollamaLoaded() });
  }, [queryClient, replyCount]);
}

// What `/api/show` says of one model, local or cloud; thinking levels included.
export function useGetOllamaModel(name: string | undefined): UseQueryResult<OllamaModelDetails, Error> {
  const { queryKey, fetch, enabled, staleTime } = modelDetailsQuery(name ?? "", useDetailsAccess());
  return useQuery<OllamaModelDetails, Error>({
    queryKey,
    queryFn: () => fetch() as Promise<OllamaModelDetails>,
    enabled: isMac() && enabled,
    staleTime,
    retry: MODEL_CAPABILITIES_RETRY,
  });
}

// What Ollama recommends: models to download, and cloud ones.
export function useListOllamaSuggestions(): UseQueryResult<OllamaSuggestions, Error> {
  return useQuery<OllamaSuggestions, Error>({
    queryKey: queryKeys.ollamaSuggestions(),
    queryFn: () => listSuggestions(ollamaClient()),
    enabled: useIsAnswering(),
    staleTime: CLOUD_MODELS_STALE_TIME_MS,
  });
}

// Takes a model out of memory. It stays installed.
export function useDeleteLoadedModel(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (model) => unloadModel(ollamaClient(), model),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.ollamaLoaded() }),
  });
}

// Removes a model from Ollama, for every app that uses it. Ask first, and never while it is writing a reply.
export function useDeleteOllamaModel(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (model) => deleteModel(ollamaClient(), model),
    onSuccess: (_done, model) => {
      queryClient.removeQueries({ queryKey: queryKeys.ollamaDetails(model) });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.ollamaInstalled() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.ollamaLoaded() });
    },
  });
}
