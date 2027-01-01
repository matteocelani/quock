// What `/api/show` says about each model in the picker: its capabilities and its context window, one request per
// model and cached for a day. A model it cannot describe falls back to the name heuristic and the bundled file.

import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import { useCallback } from "react";
import type { ModelDetails } from "@/modules/models/api/models";
import { MODEL_CAPABILITIES_RETRY } from "@/modules/models/constants";
import { inferCapabilities } from "@/modules/models/lib/inferCapabilities";
import { modelDetailsQuery, useDetailsAccess } from "@/modules/models/hooks/useDetailsAccess";
import { nextRequestTurn } from "@/modules/models/lib/requestTurns";

export function useListModelDetails(names: readonly string[]): ReadonlyMap<string, ModelDetails> {
  const access = useDetailsAccess();
  // Kept between renders: a new `combine` hands back a new map each time, and every row of the picker with it.
  const combine = useCallback(
    (
      results: UseQueryResult<ModelDetails>[],
    ): ReadonlyMap<string, ModelDetails> => {
      const byName = new Map<string, ModelDetails>();
      names.forEach((name, index) => {
        const query = results[index];
        const served =
          query !== undefined && !query.isError ? query.data : undefined;
        byName.set(
          name,
          served ?? {
            capabilities: inferCapabilities(name),
            contextLength: null,
          },
        );
      });
      return byName;
    },
    [names],
  );
  return useQueries({
    queries: names.map((name) => {
      const { queryKey, fetch, enabled, staleTime } = modelDetailsQuery(name, access);
      return {
        queryKey,
        queryFn: async (): Promise<ModelDetails> => {
          // Not the abort signal: reading it would throw away, on every close, answers worth a day.
          await nextRequestTurn();
          return fetch();
        },
        enabled,
        staleTime,
        retry: MODEL_CAPABILITIES_RETRY,
      };
    }),
    combine,
  });
}
