import React from "react";
import { useToast } from "@/lib/hooks/useToast";
import { macShell } from "@/lib/mac/macShell";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import type { CloudModel } from "@/modules/models/api/models";
import { ollamaModelReadyToast, ollamaPullFailedToast } from "@/modules/models/lib/macModelToasts";
import { localModelLabel } from "@/modules/models/lib/macModelWords";
import { describePull } from "@/modules/models/lib/pullStatus";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

export interface OllamaPullToastActions {
  onUse: (model: CloudModel) => void;
  // Opens the list a stopped download waits in.
  onShow: () => void;
}

// Says in the main window how a download ended, unless the person is in front of the list that shows it. Mounted once.
export function useOllamaPullToasts({ onUse, onShow }: OllamaPullToastActions): void {
  const toast = useToast();
  const ready = useOllamaPullsStore((s) => s.ready);
  const failed = useOllamaPullsStore((s) => (s.failedModel === null ? undefined : s.pulls.get(s.failedModel)));
  const isModelsInFront = useMacWindowStore((s) => s.frontWindow === "models");
  const isListShown = useMacModelsStore((s) => s.isLocalListShown) && isModelsInFront;
  const { status, canOpen, version } = useOllamaConnection();
  React.useEffect(() => {
    // No list will ever show a model that cannot chat, so that one is always said.
    if (ready === null || (isListShown && ready.canChat)) return;
    useOllamaPullsStore.getState().clearReady();
    const { model, canChat } = ready;
    const use = canChat ? (): void => onUse({ name: model, isOnDevice: true }) : null;
    toast({ ...ollamaModelReadyToast(localModelLabel(model), use), ...(isListShown ? {} : { window: "main" }) });
  }, [ready, isListShown, onUse, toast]);
  React.useEffect(() => {
    if (failed === undefined) return;
    useOllamaPullsStore.getState().clearFailed();
    // A connection that is gone lasts longer than a toast: the sidebar and the list say it.
    if (isListShown || failed.failure === "ollamaStopped" || failed.failure === "connectionLost") return;
    const label = localModelLabel(failed.model);
    const { detail } = describePull(failed, { isOllamaRunning: status === "running", canOpen, version }, Date.now());
    // The toast can be read in another window, with the main one closed.
    const editName = (): void => {
      macShell.openMain();
      useMacModelsStore.getState().editDownloadName(label, failed.model, "main");
    };
    toast({ ...ollamaPullFailedToast(label, failed.failure, detail, { onEditName: editName, onShow }), window: "main" });
  }, [failed, isListShown, status, canOpen, version, onShow, toast]);
}
