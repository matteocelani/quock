import React from "react";
import { askDeleteModel, explainModelInUse } from "@/components/mac/models/macModelAlerts";
import { useToast } from "@/lib/hooks/useToast";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";
import { useDeleteLoadedModel, useDeleteOllamaModel } from "@/modules/models/hooks/useOllamaModels";
import { deleteModelFailedToast, unloadFailedToast } from "@/modules/models/lib/macModelToasts";
import { localModelLabel } from "@/modules/models/lib/macModelWords";

function isReplying(model: string): boolean {
  return useOllamaRunsStore.getState().runs.some((run) => run.model === model);
}

export interface LocalModelActions {
  unload: (model: string) => void;
  // Asks first. `onDeleted` runs once Ollama has removed it.
  remove: (model: OllamaModel, onDeleted: () => void) => void;
}

export function useLocalModelActions(): LocalModelActions {
  const toast = useToast();
  const { mutateAsync: unloadModel } = useDeleteLoadedModel();
  const { mutateAsync: deleteModel } = useDeleteOllamaModel();
  return React.useMemo(() => {
    // On the promise, not in `mutate`'s own callbacks: those are dropped when the view closes before Ollama answers.
    const unload = (model: string): void => {
      unloadModel(model).catch((err: unknown) => {
        console.warn("useLocalModelActions: could not unload", err);
        toast(unloadFailedToast(localModelLabel(model), () => unload(model)));
      });
    };
    const remove = ({ model, bytes }: OllamaModel, onDeleted: () => void): void => {
      const label = localModelLabel(model);
      const run = (): void => {
        // A reply can have started while the alert was up.
        if (isReplying(model)) return explainModelInUse(label);
        deleteModel(model).then(onDeleted, (err: unknown) => {
          console.warn("useLocalModelActions: could not delete", err);
          toast(deleteModelFailedToast(label, run));
        });
      };
      if (isReplying(model)) explainModelInUse(label);
      else askDeleteModel(label, bytes, run);
    };
    return { unload, remove };
  }, [deleteModel, toast, unloadModel]);
}
