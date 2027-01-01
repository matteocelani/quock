// Resolves the user's persisted default-model preference against the live cloud-models catalogue. The chosen model NAME lives in `useSettingsStore`; this hook turns that name into a `CloudModel` object on each render. With nothing persisted, see `pickDefault`: the cloud's own top recommendation wins, and `DEFAULT_MODEL_PRIORITY` only decides when the recommendations carry nothing cloud-side.

import React from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import {
  findAvailableModel,
  isCloudChoiceUnavailable,
  useAvailableModels,
} from "@/modules/models/hooks/useAvailableModels";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { chooseMacModel } from "@/modules/models/lib/macDefaultModel";
import { DEFAULT_MODEL_PRIORITY } from "@/modules/models/constants";
import { isMac } from "@/lib/device/idiom";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";

export interface UseSelectedModelResult {
  model: CloudModel | null;
  setModel: (model: CloudModel) => void;
}
// A first launch takes the cloud's own top recommendation, which is the one ranking anyone publishes. Only when the
// recommendations carry nothing usable does our own priority list decide, and the last resort is whatever came first.
function pickDefault(models: readonly CloudModel[]): CloudModel | null {
  if (models.length === 0) return null;
  const recommended = models.find((m) => m.isRecommended === true);
  if (recommended) return recommended;
  for (const key of DEFAULT_MODEL_PRIORITY) {
    const lowered = key.toLowerCase();
    const match = models.find((m) => m.name.toLowerCase().includes(lowered));
    if (match) return match;
  }
  return models[0] ?? null;
}

export function useSelectedModel(): UseSelectedModelResult {
  const { data: cloudModels } = useAvailableModels();
  const { isAuthenticated } = useAuth();
  const isOnMac = isMac();
  const { data: installed } = useListInstalledOnDeviceModels();
  const isMacListPending = useOllamaStore((s) => s.phase === "unknown" || s.phase === "running") && installed === undefined;
  const storedName = useSettingsStore((s) => s.selectedModelName);
  const setSelectedModelName = useSettingsStore(
    (s) => s.setSelectedModelName,
  );
  const setModel = React.useCallback(
    (model: CloudModel): void => {
      setSelectedModelName(model.name);
    },
    [setSelectedModelName],
  );
  const resolved = React.useMemo<CloudModel | null>(() => {
    if (!cloudModels || cloudModels.length === 0) {
      return null;
    }
    if (storedName) {
      const match = findAvailableModel(storedName, cloudModels);
      if (match) return match;
      // A local default that was removed, or is not listed yet, leaves the choice to the user: a cloud default would
      // take messages meant for the phone. Signed out, a stored pick is simply gone, so the local default below applies.
      if (
        (isAuthenticated || isOnMac) &&
        (isLocalModelName(storedName) ||
          isCloudChoiceUnavailable(storedName, cloudModels))
      ) {
        return null;
      }
      // Stored model is no longer offered; fall through to the priority default.
    }
    // Nothing chosen on a Mac: wait for Ollama's own list, or the cloud would answer for a moment before it.
    if (isOnMac) return isMacListPending ? null : chooseMacModel(cloudModels);
    const cloudDefault = pickDefault(
      cloudModels.filter((m) => m.isOnDevice !== true),
    );
    // With no account there is no cloud to default to: the first model on this device is the default.
    if (cloudDefault === null && !isAuthenticated) {
      return cloudModels.find((m) => m.isOnDevice === true) ?? null;
    }
    return cloudDefault;
  }, [cloudModels, storedName, isAuthenticated, isOnMac, isMacListPending]);
  return React.useMemo<UseSelectedModelResult>(
    () => ({ model: resolved, setModel }),
    [resolved, setModel],
  );
}
