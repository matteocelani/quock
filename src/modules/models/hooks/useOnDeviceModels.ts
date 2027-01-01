// The two lists behind the picker's on-device section: what is already on this phone, read from disk, and the models
// Ollama has for download, with what this device can do with each.

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";
import { isMac } from "@/lib/device/idiom";
import { isAndroid } from "@/lib/device/platform";
import { ollamaClient } from "@/lib/ollama/client";
import {
  fetchOnDeviceCatalog,
  isOnDeviceSupported,
  listInstalledOnDeviceModels,
  onDeviceMemoryBudget,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { listInstalledModels } from "@/modules/models/api/ollamaModels";
import { ON_DEVICE_CATALOG } from "@/lib/onDevice/catalog";
import { OLLAMA_MODELS_STALE_TIME_MS, ON_DEVICE_CATALOG_STALE_TIME_MS } from "@/modules/models/constants";
import {
  bundledLibrary,
  liveLibrary,
  loadLocalCatalog,
  type LibraryModel,
} from "@/modules/models/lib/localLibrary";

export function useListInstalledOnDeviceModels(): UseQueryResult<
  OnDeviceModelInfo[],
  Error
> {
  // On the Mac Ollama holds the models, and the Models window shares this entry.
  const isOnMac = isMac();
  const isOllamaRunning = useOllamaStore((s) => s.phase === "running");
  return useQuery<OnDeviceModelInfo[], Error>({
    queryKey: isOnMac ? queryKeys.ollamaInstalled() : queryKeys.onDeviceInstalled(),
    queryFn: (): Promise<OnDeviceModelInfo[]> =>
      isOnMac ? listInstalledModels(ollamaClient()) : Promise.resolve(listInstalledOnDeviceModels()),
    enabled: isOnMac ? isOllamaRunning : isOnDeviceSupported(),
    // Only a pull or a removal changes it, and both invalidate this key.
    staleTime: isOnMac ? OLLAMA_MODELS_STALE_TIME_MS : Infinity,
  });
}

export interface OnDeviceCatalog {
  data: readonly LibraryModel[] | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => unknown;
}

const NOTHING_TO_REFETCH = (): void => undefined;

function toLiveLibrary(entries: OnDeviceModelInfo[]): LibraryModel[] {
  return liveLibrary(entries, ON_DEVICE_CATALOG);
}

// Every model Ollama has for download. Apple devices read it from the bundled file, so it is there at once, offline
// too. Android still asks the registry about its curated builds: the file lacks the facts a GGUF build needs.
export function useListOnDeviceCatalog(isEnabled: boolean): OnDeviceCatalog {
  const isListed = isEnabled && isOnDeviceSupported();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.onDeviceCatalog(),
    queryFn: () => fetchOnDeviceCatalog(ON_DEVICE_CATALOG),
    select: toLiveLibrary,
    enabled: isListed && isAndroid(),
    staleTime: ON_DEVICE_CATALOG_STALE_TIME_MS,
  });
  const bundled = useMemo(
    () =>
      isListed && !isAndroid()
        ? bundledLibrary(
            loadLocalCatalog(),
            ON_DEVICE_CATALOG,
            onDeviceMemoryBudget(),
          )
        : undefined,
    [isListed],
  );
  return isAndroid()
    ? { data, isLoading, error, refetch }
    : {
        data: bundled,
        isLoading: false,
        error: null,
        refetch: NOTHING_TO_REFETCH,
      };
}
