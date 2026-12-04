// Tries a download again by itself once the free space grows (081): the person was sent to iPhone Storage, and coming
// back to a download that simply carries on is the whole point. Runs while the picker is open, and on every return
// to the app, which is when that space was made.

import { Paths } from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  STORAGE_RETRY_MIN_GROWTH_BYTES,
  STORAGE_RETRY_POLL_MS,
} from "@/modules/models/constants";
import { hasSpaceGrown, isStoppedForStorage } from "@/modules/models/lib/downloadStatus";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

function readFreeBytes(): number | null {
  try {
    return Paths.availableDiskSpace;
  } catch (err: unknown) {
    console.warn("useRetryWhenSpaceFrees: could not read free space", err);
    return null;
  }
}

// Returns the models whose free space has changed since they stopped: only those offer Try Again.
export function useRetryWhenSpaceFrees(
  isEnabled: boolean,
  downloads: ReadonlyMap<string, OnDeviceDownload>,
  retry: (model: string) => void,
): ReadonlySet<string> {
  // The free space each stopped download last saw; a retry that fails again starts from what it saw then.
  const baselines = useRef(new Map<string, number>());
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  // Read through a ref: progress ticks of other downloads must not restart the timer.
  const downloadsRef = useRef(downloads);
  downloadsRef.current = downloads;
  const stopped = [...downloads.entries()].filter(([, d]) => isStoppedForStorage(d)).map(([model]) => model);
  const stoppedKey = stopped.join("|");

  const check = useCallback((): void => {
    const free = readFreeBytes();
    if (free === null) return;
    const grown: string[] = [];
    for (const model of stoppedKey === "" ? [] : stoppedKey.split("|")) {
      const baseline = baselines.current.get(model) ?? downloadsRef.current.get(model)?.freeBytesAtFailure;
      if (baseline === undefined) baselines.current.set(model, free);
      else if (hasSpaceGrown(baseline, free, STORAGE_RETRY_MIN_GROWTH_BYTES)) {
        baselines.current.delete(model);
        grown.push(model);
      }
    }
    if (grown.length === 0) return;
    setChanged((prev) => new Set([...prev, ...grown]));
    grown.forEach(retry);
  }, [stoppedKey, retry]);

  useEffect(() => {
    // A download that is gone (finished, cancelled) forgets what it saw.
    for (const model of [...baselines.current.keys()]) if (!downloads.has(model)) baselines.current.delete(model);
    setChanged((prev) => {
      const kept = [...prev].filter((model) => downloads.has(model));
      return kept.length === prev.size ? prev : new Set(kept);
    });
  }, [downloads]);

  useEffect(() => {
    if (!isEnabled || stoppedKey === "") return;
    check();
    const timer = setInterval(check, STORAGE_RETRY_POLL_MS);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") check();
    });
    return (): void => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [isEnabled, stoppedKey, check]);

  return changed;
}
