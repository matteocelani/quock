// Downloads an Ollama MLX build to the phone. Progress lives in a volatile store so the picker row can show it, and
// the installed list is refreshed once the files are verified, which is what makes the model selectable.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import {
  cancelOnDevicePull,
  listUnfinishedOnDevicePulls,
  pauseOnDevicePull,
  pullOnDeviceModel,
} from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { cancelDownloadFailedToast, pauseDownloadFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { readFreeBytes } from "@/modules/models/lib/freeDiskSpace";
import { classifyDownloadError } from "@/modules/models/lib/localModels";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";

// The pull each row is about, app-wide like the downloads themselves. An earlier one can go on for a while after a pause
// or a cancel, and what it says then is not about the row.
const latestRuns = new Map<string, symbol>();

function isLatestRun(model: string, run: symbol | undefined): boolean {
  return run !== undefined && latestRuns.get(model) === run;
}

// Lets go of the running pull; the function returned takes it back, for when it could not be stopped.
function dropRun(model: string): () => void {
  const run = latestRuns.get(model);
  latestRuns.delete(model);
  return () => {
    if (run !== undefined && !latestRuns.has(model)) latestRuns.set(model, run);
  };
}

// Once per launch, whichever window asks first.
let hasRestored = false;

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
  const restore = useOnDeviceDownloadsStore((s) => s.restore);
  const mutation = useMutation<void, Error, string, symbol>({
    mutationFn: (model: string) => {
      const run = latestRuns.get(model);
      return pullOnDeviceModel(model, (progress) => {
        if (isLatestRun(model, run)) setProgress(model, progress.completed, progress.total);
      });
    },
    onMutate: (model) => {
      const run = Symbol(model);
      latestRuns.set(model, run);
      begin(model);
      return run;
    },
    onSuccess: async (_data, model, run) => {
      // Whichever run installed it, the model is there.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.onDeviceInstalled(),
      });
      if (!isLatestRun(model, run)) return;
      const total = useOnDeviceDownloadsStore.getState().downloads.get(model)?.total ?? 0;
      clear(model);
      onReadyRef.current?.({ model, totalBytes: total });
    },
    onError: (err, model, run) => {
      if (!isLatestRun(model, run)) return;
      const download = useOnDeviceDownloadsStore.getState().downloads.get(model);
      // A pull the user paused or cancelled ends with an error of its own; that is not a failure to report.
      if (download === undefined || download.isPaused) return;
      console.warn("useCreateOnDeviceModel: pull failed", err);
      // What a later free-space check is measured against; unknown leaves the first check to set it.
      setFailed(model, err.message, classifyDownloadError(err.message) === "storage" ? readFreeBytes() ?? undefined : undefined);
    },
  });
  const { mutate } = mutation;
  // What an earlier launch left unfinished is in no list but the native one, and holds gigabytes.
  useEffect(() => {
    async function restoreUnfinished(): Promise<void> {
      if (hasRestored) return;
      hasRestored = true;
      for (const { model, completed, total, isActive } of await listUnfinishedOnDevicePulls()) {
        // Tapped again before the answer came.
        if (useOnDeviceDownloadsStore.getState().downloads.has(model)) continue;
        restore(model, completed, total);
        if (isActive) mutate(model);
      }
    }
    const start = (): void => {
      restoreUnfinished().catch((err: unknown) => console.warn("useCreateOnDeviceModel: could not list unfinished downloads", err));
    };
    // The system may launch the app in the background to hand over files, where installing one would fail: no GPU there.
    if (AppState.currentState !== "background") {
      start();
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") start();
    });
    return (): void => subscription.remove();
  }, [mutate, restore]);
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
      const takeBack = dropRun(model);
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
          takeBack();
          toastRef.current(cancelDownloadFailedToast(model, () => cancel(model)));
        });
    },
    redownload: (model): void => {
      dropRun(model);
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
