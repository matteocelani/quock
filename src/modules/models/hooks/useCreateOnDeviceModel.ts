// Downloads an Ollama MLX build to the phone. Progress lives in a volatile store so the picker row can show it, and
// the installed list is refreshed once the files are verified, which is what makes the model selectable.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Paths } from "expo-file-system";
import { useRef } from "react";
import {
  cancelOnDevicePull,
  pauseOnDevicePull,
  pullOnDeviceModel,
} from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { cancelDownloadFailedToast, pauseDownloadFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { classifyDownloadError } from "@/modules/models/lib/localModels";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";

// What a later free-space check is measured against; unknown leaves the first check to set it.
function readFreeBytes(): number | undefined {
  try {
    return Paths.availableDiskSpace;
  } catch (err: unknown) {
    console.warn("useCreateOnDeviceModel: could not read free space", err);
    return undefined;
  }
}

export interface OnDeviceModelReady {
  model: string;
  totalBytes: number;
}

export interface UseCreateOnDeviceModelResult {
  pull: (model: string) => void;
  // Keeps the files, so the next `pull` carries on; `cancel` deletes them.
  pause: (model: string) => void;
  cancel: (model: string) => void;
  // Deletes the damaged files first: resuming would only carry on from them.
  redownload: (model: string) => void;
}

export function useCreateOnDeviceModel(
  onReady?: (ready: OnDeviceModelReady) => void,
): UseCreateOnDeviceModelResult {
  const queryClient = useQueryClient();
  // The download outlives the render that started it, so it reports to the latest callback.
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const begin = useOnDeviceDownloadsStore((s) => s.begin);
  const setProgress = useOnDeviceDownloadsStore((s) => s.setProgress);
  const setFailed = useOnDeviceDownloadsStore((s) => s.setFailed);
  const setPaused = useOnDeviceDownloadsStore((s) => s.setPaused);
  const clear = useOnDeviceDownloadsStore((s) => s.clear);
  const mutation = useMutation<void, Error, string>({
    mutationFn: (model: string) =>
      pullOnDeviceModel(model, (progress) =>
        setProgress(model, progress.completed, progress.total),
      ),
    onMutate: (model) => begin(model),
    onSuccess: async (_data, model) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.onDeviceInstalled(),
      });
      const total = useOnDeviceDownloadsStore.getState().downloads.get(model)?.total ?? 0;
      clear(model);
      onReadyRef.current?.({ model, totalBytes: total });
    },
    onError: (err, model) => {
      const download = useOnDeviceDownloadsStore.getState().downloads.get(model);
      // A pull the user paused or cancelled ends with an error of its own; that is not a failure to report.
      if (download === undefined || download.isPaused) return;
      console.warn("useCreateOnDeviceModel: pull failed", err);
      setFailed(model, err.message, classifyDownloadError(err.message) === "storage" ? readFreeBytes() : undefined);
    },
  });
  return {
    pull: mutation.mutate,
    pause: function pause(model: string): void {
      setPaused(model);
      pauseOnDevicePull(model).catch((err: unknown) => {
        console.warn("useCreateOnDeviceModel: pause failed", err);
        // The pull is still running, so the row goes back to downloading, unless a cancel already took it away.
        if (useOnDeviceDownloadsStore.getState().downloads.get(model)?.isPaused === true) begin(model);
        toastRef.current(pauseDownloadFailedToast(model, () => pause(model)));
      });
    },
    cancel: function cancel(model: string): void {
      clear(model);
      cancelOnDevicePull(model)
        .then(() =>
          Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.onDeviceInstalled() }),
            queryClient.invalidateQueries({ queryKey: queryKeys.onDeviceCatalog() }),
          ]),
        )
        .catch((err: unknown) => {
          console.warn("useCreateOnDeviceModel: cancel failed", err);
          toastRef.current(cancelDownloadFailedToast(model, () => cancel(model)));
        });
    },
    redownload: (model): void => {
      clear(model);
      begin(model);
      cancelOnDevicePull(model)
        .then(() => mutation.mutate(model))
        .catch((err: unknown) => {
          console.warn("useCreateOnDeviceModel: could not delete the damaged files", err);
          setFailed(model, err instanceof Error ? err.message : undefined);
        });
    },
  };
}
