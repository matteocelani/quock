import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { useShallow } from "zustand/react/shallow";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { withTag } from "@/lib/ollama/modelNames";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";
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
      // Details too: a download over an older version of the model changes what it can do.
      const isInstalled = await startOllamaPull(name, () => queryClient.invalidateQueries({ queryKey: queryKeys.ollamaRoot() }));
      if (!isInstalled) return false;
      // Ollama's own spelling: it takes a name in any case and lists it as its library writes it.
      const model = withTag(name);
      const list = queryClient.getQueryState<OllamaModel[]>(queryKeys.ollamaInstalled());
      const listed = list?.data?.find((m) => m.model.toLowerCase() === model.toLowerCase());
      // Only models that can chat are listed, but a list that could not be read again says nothing of this one.
      const isListFresh = list?.status === "success" && !list.isInvalidated;
      useOllamaPullsStore.getState().setReady({ model: listed?.model ?? model, canChat: listed !== undefined || !isListFresh });
      return true;
    },
    [queryClient],
  );
  return React.useMemo(() => ({ start, pause: pauseOllamaPull, cancel: cancelOllamaPull }), [start]);
}

// Every download there is, in the order they were started.
export function useListOllamaPulls(): readonly OllamaPull[] {
  return useOllamaPullsStore(useShallow((s) => [...s.pulls.values()]));
}
