// Removes a downloaded model from the phone. Both lists are refreshed: the model leaves the installed list and, if it
// still fits, returns to the ones offered for download.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { removeOnDeviceModel } from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import { removeModelFailedToast } from "@/lib/hooks/toastCatalog";

export interface UseDeleteOnDeviceModelResult {
  remove: (model: string) => void;
}

export function useDeleteOnDeviceModel(): UseDeleteOnDeviceModelResult {
  const queryClient = useQueryClient();
  const toast = useToast();
  const retryRef = useRef<(model: string) => void>(() => undefined);
  const mutation = useMutation<void, Error, string>({
    mutationFn: removeOnDeviceModel,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.onDeviceInstalled(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.onDeviceCatalog(),
        }),
      ]);
    },
    onError: (err, model) => {
      console.warn("useDeleteOnDeviceModel: remove failed", err);
      toast(removeModelFailedToast(model, err.message, (): void => retryRef.current(model)));
    },
  });
  retryRef.current = mutation.mutate;
  return { remove: mutation.mutate };
}
