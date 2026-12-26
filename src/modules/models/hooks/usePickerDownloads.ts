// The downloads as the picker needs them now: every progress event while a page draws it, otherwise only the changes
// that start, stop or end one, so a download never renders the closed sheet or the cloud list several times a second.

import { useRef } from "react";
import {
  useOnDeviceDownloadsStore,
  type OnDeviceDownload,
} from "@/modules/models/stores/onDeviceDownloads.store";

type Downloads = ReadonlyMap<string, OnDeviceDownload>;

// The same downloads, each running or stopped for the same reason: only the bytes may differ.
function isSameStatus(held: Downloads, next: Downloads): boolean {
  if (held.size !== next.size) return false;
  return [...next].every(([model, download]) => {
    const before = held.get(model);
    return (
      before !== undefined &&
      before.hasFailed === download.hasFailed &&
      before.isPaused === download.isPaused &&
      before.errorMessage === download.errorMessage &&
      before.freeBytesAtFailure === download.freeBytesAtFailure
    );
  });
}

export function usePickerDownloads(isProgressShown: boolean): Downloads {
  const held = useRef<Downloads>(new Map());
  return useOnDeviceDownloadsStore((s) => {
    if (isProgressShown || !isSameStatus(held.current, s.downloads))
      held.current = s.downloads;
    return held.current;
  });
}
