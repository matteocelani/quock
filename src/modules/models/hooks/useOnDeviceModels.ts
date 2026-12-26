// The two lists behind the picker's on-device section: what is already on this phone, read from disk, and the models
// Ollama has for download, with what this device can do with each.

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";
import { isAndroid } from "@/lib/device/platform";
import {
  fetchOnDeviceCatalog,
  isOnDeviceSupported,
  listInstalledOnDeviceModels,
  onDeviceMemoryBudget,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { ON_DEVICE_CATALOG } from "@/lib/onDevice/catalog";
import { ON_DEVICE_CATALOG_STALE_TIME_MS } from "@/modules/models/constants";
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
  return useQuery<OnDeviceModelInfo[], Error>({
    queryKey: queryKeys.onDeviceInstalled(),
    queryFn: (): Promise<OnDeviceModelInfo[]> =>
      Promise.resolve(listInstalledOnDeviceModels()),
    enabled: isOnDeviceSupported(),
    // Only a pull or a removal changes it, and both invalidate this key.
    staleTime: Infinity,
  });
}

export interface OnDeviceCatalog {
  data: readonly LibraryModel[] | undefined;
  isLoading: boolean;
  isError: boolean;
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
  const { data, isLoading, isError, error, refetch } = useQuery({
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
    ? { data, isLoading, isError, error, refetch }
    : {
        data: bundled,
        isLoading: false,
        isError: false,
        error: null,
        refetch: NOTHING_TO_REFETCH,
      };
}
