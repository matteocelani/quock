import React from "react";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";

// Until somebody chooses, the newest model here answers new chats; the first one found is kept, or each download would
// take them over unasked. Mounted once by the Mac's window.
export function useKeepDefaultModel(): void {
  const isUnset = useSettingsStore((s) => s.selectedModelName === null);
  const isRunning = useOllamaStore((s) => s.phase === "running");
  const { data: installed } = useListOllamaModels();
  const { model, setModel } = useSelectedModel();
  React.useEffect(() => {
    // Before Ollama has answered, the cloud may stand in for a model of this Mac.
    if (isUnset && isRunning && installed !== undefined && model !== null) setModel(model);
  }, [installed, isRunning, isUnset, model, setModel]);
}
