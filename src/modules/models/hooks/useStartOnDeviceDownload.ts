// The one live check of the library: the tapped build, asked of the registry before its download is offered. Listing
// asks nothing, so this is where a build that is gone or no longer fits is found out.

import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { isAndroid } from "@/lib/device/platform";
import { useToast } from "@/lib/hooks/useToast";
import {
  fetchOnDeviceCatalog,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import {
  modelCheckFailedToast,
  modelUnavailableToast,
} from "@/modules/models/lib/downloadCheckToasts";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import type { LibrarySize } from "@/modules/models/lib/localLibrary";

export type DownloadOffer = Pick<OnDeviceModelInfo, "model" | "bytes">;

export interface UseStartOnDeviceDownloadResult {
  start: (size: LibrarySize) => void;
  // The build being asked about, null when none is.
  checkingModel: string | null;
}

export function useStartOnDeviceDownload(
  isLibraryShown: boolean,
  onOffer: (offer: DownloadOffer) => void,
): UseStartOnDeviceDownloadResult {
  const toast = useToast();
  const { mutate, reset, isPending, variables } = useMutation<
    OnDeviceModelInfo | undefined,
    Error,
    string
  >({
    mutationFn: async (model) => (await fetchOnDeviceCatalog([model]))[0],
  });
  const isShown = useRef(isLibraryShown);
  const check = useCallback(
    function check(model: string): void {
      // The toast's Try Again outlives the library, and there is no page left to raise the alert on.
      if (!isShown.current) return;
      mutate(model, {
        onSuccess: (entry) => {
          if (entry) onOffer(entry);
          else toast(modelUnavailableToast(formatModelName(model)));
        },
        onError: (err) => {
          console.warn("useStartOnDeviceDownload: check failed", err);
          toast(
            modelCheckFailedToast(formatModelName(model), () => check(model)),
          );
        },
      });
    },
    [mutate, onOffer, toast],
  );
  // An answer that lands after the person left the library is dropped, not turned into an alert over another page.
  useEffect(() => {
    isShown.current = isLibraryShown;
    if (!isLibraryShown) reset();
  }, [isLibraryShown, reset]);
  const start = useCallback(
    ({ model, bytes }: LibrarySize): void => {
      // Android's list came from this same check moments ago.
      if (isAndroid() && bytes !== null) onOffer({ model, bytes });
      else check(model);
    },
    [check, onOffer],
  );
  return { start, checkingModel: isPending ? variables : null };
}
