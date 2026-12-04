// Downloads an Ollama MLX build to the phone. Progress lives in a volatile store so the picker row can show it, and
// the installed list is refreshed once the files are verified, which is what makes the model selectable.
// A download can also be paused (its files kept, so `pull` carries on) or cancelled (its files deleted), and a damaged
// one is downloaded again from nothing.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Paths } from "expo-file-system";
import {
  cancelOnDevicePull,
  pauseOnDevicePull,
  pullOnDeviceModel,
} from "@/lib/onDevice/onDeviceLLM";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { modelReadyToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useUIStore } from "@/lib/stores/ui.store";
import { useActiveChatStore } from "@/modules/chat/stores/activeChat.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { classifyDownloadError, formatModelBytes } from "@/modules/models/lib/localModels";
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

export interface UseCreateOnDeviceModelResult {
  pull: (model: string) => void;
  pause: (model: string) => void;
  cancel: (model: string) => void;
  // Deletes the damaged files first: resuming would only carry on from them.
  redownload: (model: string) => void;
}

export function useCreateOnDeviceModel(): UseCreateOnDeviceModelResult {
  const queryClient = useQueryClient();
  const { chats } = useDb();
  const toast = useToast();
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
      // The picker's row already says it while the picker is open; finished elsewhere, a toast says it and offers Use.
      if (useUIStore.getState().modelPickerOpen) return;
      toast(
        modelReadyToast(formatModelName(model), formatModelBytes(total), (): void => {
          const chatId = useActiveChatStore.getState().chatId;
          if (chatId === null) return;
          const previous = queryClient.getQueryData<string | null>(queryKeys.chatModel(chatId));
          queryClient.setQueryData(queryKeys.chatModel(chatId), model);
          chats.setModel(chatId, model).catch((err: unknown) => {
            console.warn("useCreateOnDeviceModel: could not use the model", err);
            queryClient.setQueryData(queryKeys.chatModel(chatId), previous ?? null);
          });
        }),
      );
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
    pause: (model): void => {
      setPaused(model);
      pauseOnDevicePull(model).catch((err: unknown) => {
        console.warn("useCreateOnDeviceModel: pause failed", err);
      });
    },
    cancel: (model): void => {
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
