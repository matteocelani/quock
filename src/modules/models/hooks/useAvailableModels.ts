// Every model a chat can run on: the cloud catalogue plus the MLX builds already downloaded to this phone. The local
// ones still resolve offline, when the cloud list cannot load at all.

import React from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import {
  isOnDeviceModelName,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import {
  APPLE_INTELLIGENCE_CLOUD_MODEL,
  canPickAppleIntelligence,
} from "@/modules/models/lib/appleIntelligenceModel";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

export interface UseAvailableModelsResult {
  data: CloudModel[] | undefined;
  isLoading: boolean;
  isError: boolean;
}

// Local models trail the cloud ones and are listed as soon as they are known, so a local choice resolves while the
// cloud list is still loading; the default is picked from the cloud models alone.
export function mergeAvailableModels(
  cloud: Pick<
    ReturnType<typeof useCloudModels>,
    "data" | "isLoading" | "isError"
  >,
  installed: readonly OnDeviceModelInfo[] | undefined,
  apple: AppleIntelligenceState = "notEligible",
): UseAvailableModelsResult {
  const local: CloudModel[] = (installed ?? []).map((m) => ({
    name: m.model,
    isOnDevice: true,
    bytes: m.bytes,
  }));
  // Apple Intelligence leads the local models, as the picker draws it, and only while it can answer.
  if (canPickAppleIntelligence(apple)) local.unshift(APPLE_INTELLIGENCE_CLOUD_MODEL);
  const data = [...(cloud.data ?? []), ...local];
  if (data.length === 0) {
    return {
      data: undefined,
      isLoading: cloud.isLoading,
      isError: cloud.isError,
    };
  }
  return { data, isLoading: false, isError: false };
}

// A cloud model the user chose cannot be resolved while only local models are listed (paused offline query, failed
// fetch); resolving to a local default instead would run their message on a different model and pin the chat to it.
export function isCloudChoiceUnavailable(
  name: string,
  models: readonly CloudModel[],
): boolean {
  return !isOnDeviceModelName(name) && !models.some((m) => !m.isOnDevice);
}

export function useAvailableModels(): UseAvailableModelsResult {
  const cloud = useCloudModels();
  const installed = useListInstalledOnDeviceModels();
  const apple = useAppleIntelligence();
  return React.useMemo<UseAvailableModelsResult>(
    () => mergeAvailableModels(cloud, installed.data, apple),
    [cloud, installed.data, apple],
  );
}
