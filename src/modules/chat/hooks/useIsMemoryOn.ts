import { takesMemoryFacts } from "@/lib/onDevice/onDeviceLLM";
import { useSettingsStore } from "@/lib/stores/settings.store";

// Whether a message to this model travels with the remembered facts: the user's setting, unless they only harm the model.
export function useIsMemoryOn(modelName: string | undefined): boolean {
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  return (
    isMemoryEnabled && (modelName === undefined || takesMemoryFacts(modelName))
  );
}
