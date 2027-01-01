// Every model a chat can run on: the cloud catalogue plus the MLX builds already downloaded to this phone. The local
// ones still resolve offline, when the cloud list cannot load at all.

import React from "react";
import {
  normalizeModelName,
  toCloudSpelling,
  type CloudModel,
} from "@/modules/models/api/models";
import { useIsCloudOpen } from "@/modules/auth/hooks/useOllamaAccount";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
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
  // A bare name the phone has held means the local model, so the cloud's twin goes by the spelling only the cloud uses.
  const served = (cloud.data ?? []).map((m) =>
    isLocalModelName(m.name) ? { ...m, name: toCloudSpelling(m.name) } : m,
  );
  const data = [...served, ...local];
  if (data.length === 0) {
    return {
      data: undefined,
      isLoading: cloud.isLoading,
      isError: cloud.isError,
    };
  }
  return { data, isLoading: false, isError: false };
}

// The listed model a stored name means. Compared on the bare name, since chats pinned before the catalogue became the
// source hold `glm-5.2:cloud` for its `glm-5.2`, but only on the name's own side: the other side is another model.
export function findAvailableModel(
  name: string,
  models: readonly CloudModel[],
): CloudModel | null {
  const key = normalizeModelName(name);
  const isLocal = isLocalModelName(name);
  return (
    models.find(
      (m) =>
        (m.isOnDevice === true) === isLocal &&
        normalizeModelName(m.name) === key,
    ) ?? null
  );
}

// A cloud model the user chose cannot be resolved while only local models are listed (paused offline query, failed
// fetch); resolving to a local default instead would run their message on a different model and pin the chat to it.
export function isCloudChoiceUnavailable(
  name: string,
  models: readonly CloudModel[],
): boolean {
  return !isLocalModelName(name) && !models.some((m) => !m.isOnDevice);
}

// What the cloud offers with no account.
const NO_CLOUD = {
  data: undefined,
  isLoading: false,
  isError: false,
} as const;

export function useAvailableModels(): UseAvailableModelsResult {
  const isCloudOpen = useIsCloudOpen();
  // Its fields, never the result itself: that is a new object on every render, which would undo the memo below.
  const { data, isLoading, isError } = useCloudModels();
  const installed = useListInstalledOnDeviceModels();
  const apple = useAppleIntelligence();
  return React.useMemo<UseAvailableModelsResult>(
    // Turning a query off keeps its cached list, which after a sign-out would still hand a chat a cloud model.
    () =>
      mergeAvailableModels(
        isCloudOpen ? { data, isLoading, isError } : NO_CLOUD,
        installed.data,
        apple,
      ),
    [data, isLoading, isError, installed.data, apple, isCloudOpen],
  );
}
