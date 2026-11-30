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

export interface UseAvailableModelsResult {
  data: CloudModel[] | undefined;
  isLoading: boolean;
  isError: boolean;
}

// Local models trail the cloud ones so the default never lands on one, and wait for a cloud list that is still loading
// so a cloud-pinned chat is not resolved to a local model on a cold start.
export function mergeAvailableModels(
  cloud: Pick<
    ReturnType<typeof useCloudModels>,
    "data" | "isLoading" | "isError"
  >,
  installed: readonly OnDeviceModelInfo[] | undefined,
): UseAvailableModelsResult {
  const local: CloudModel[] = (installed ?? []).map((m) => ({
    name: m.model,
    isOnDevice: true,
    bytes: m.bytes,
  }));
  if (!cloud.data && (cloud.isLoading || local.length === 0)) {
    return {
      data: undefined,
      isLoading: cloud.isLoading,
      isError: cloud.isError,
    };
  }
  return {
    data: [...(cloud.data ?? []), ...local],
    isLoading: false,
    isError: false,
  };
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
  return React.useMemo<UseAvailableModelsResult>(
    () => mergeAvailableModels(cloud, installed.data),
    [cloud, installed.data],
  );
}
