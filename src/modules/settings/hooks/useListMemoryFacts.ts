// The remembered facts, read from SQLite into the query cache so a change made by any writer reaches an open Memory page.

import { useEffect } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { DbMemoryFact } from "@/lib/db/types";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { factsLoadFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { MEMORY_FACTS_GC_TIME_MS } from "@/modules/settings/constants";

// `seed` stands in for the stored facts (a design frame), so nothing is read from the database.
export function useListMemoryFacts(
  seed?: DbMemoryFact[],
): UseQueryResult<DbMemoryFact[], Error> {
  const { memory } = useDb();
  const toast = useToast();
  const query = useQuery<DbMemoryFact[], Error>({
    queryKey: queryKeys.memoryFacts(),
    queryFn: () => memory.list(),
    enabled: seed === undefined,
    initialData: seed,
    gcTime: MEMORY_FACTS_GC_TIME_MS,
    // A local read that failed will fail again: the toast's Try Again is the retry.
    retry: false,
  });
  const { error, refetch } = query;
  useEffect(() => {
    if (error === null) return;
    console.warn("useListMemoryFacts: list failed", error);
    toast(factsLoadFailedToast((): void => void refetch()));
  }, [error, refetch, toast]);
  return query;
}
