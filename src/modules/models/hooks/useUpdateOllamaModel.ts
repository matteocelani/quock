import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";
import { useCreateOllamaModel } from "@/modules/models/hooks/useCreateOllamaModel";
import { alreadyUpToDateToast } from "@/modules/models/lib/macModelToasts";
import { localModelLabel } from "@/modules/models/lib/macModelWords";

// The same download again: what changed comes down in its row, and a model that did not change says so.
export function useUpdateOllamaModel(): (model: OllamaModel) => Promise<void> {
  const queryClient = useQueryClient();
  const { start } = useCreateOllamaModel();
  const toast = useToast();
  return React.useCallback(
    async (model): Promise<void> => {
      if (!(await start(model.model))) return;
      const installed = queryClient.getQueryData<OllamaModel[]>(queryKeys.ollamaInstalled());
      const isSame = installed?.some((m) => m.model === model.model && m.digest === model.digest) === true;
      if (isSame) toast(alreadyUpToDateToast(localModelLabel(model.model)));
    },
    [queryClient, start, toast],
  );
}
