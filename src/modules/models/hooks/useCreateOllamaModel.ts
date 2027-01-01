import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { useShallow } from "zustand/react/shallow";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { cancelOllamaPull, pauseOllamaPull, startOllamaPull } from "@/modules/models/lib/ollamaPulls";
import { type OllamaPull, useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

export interface OllamaPullActions {
  // Also resumes: it is the same request, and Ollama carries on from what it kept.
  start: (name: string) => Promise<boolean>;
  pause: (model: string) => void;
  cancel: (model: string) => void;
}

// Downloads go on when the view that started them closes.
export function useCreateOllamaModel(): OllamaPullActions {
  const queryClient = useQueryClient();
  const start = React.useCallback(
    async (name: string): Promise<boolean> => {
      const isInstalled = await startOllamaPull(name);
      // Details too: a download over an older version of the model changes what it can do.
      if (isInstalled) await queryClient.invalidateQueries({ queryKey: queryKeys.ollamaRoot() });
      return isInstalled;
    },
    [queryClient],
  );
  return React.useMemo(() => ({ start, pause: pauseOllamaPull, cancel: cancelOllamaPull }), [start]);
}

// Every download there is, in the order they were started.
export function useListOllamaPulls(): readonly OllamaPull[] {
  return useOllamaPullsStore(useShallow((s) => [...s.pulls.values()]));
}
