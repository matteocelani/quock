// The one cache of the app. Every window reads it, so a change made in one shows in the others.

import { QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME_MS } from "@/lib/constants/magic-numbers";

// `networkMode: "always"` lets queries run offline since the local repos serve cached data.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
      staleTime: QUERY_STALE_TIME_MS,
    },
    mutations: {
      networkMode: "always",
    },
  },
});
