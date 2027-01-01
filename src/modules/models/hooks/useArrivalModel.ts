import React from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useListLoadedModels } from "@/modules/models/hooks/useOllamaModels";
import { chooseMacModel } from "@/modules/models/lib/macDefaultModel";

// The model a Mac's first chat starts on, once the first run ends: the one in memory, if any, leads. Store it with
// `useSelectedModel().setModel`; null while nothing can answer.
export function useArrivalModel(): CloudModel | null {
  const { data: models } = useAvailableModels();
  const { data: loaded } = useListLoadedModels();
  return React.useMemo(() => chooseMacModel(models ?? [], loaded?.map((m) => m.model)), [models, loaded]);
}
