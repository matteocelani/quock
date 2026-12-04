// Pulls of on-device models in flight. Volatile by nature: a pull that outlives the process is resumed by the native
// store, file by file, the next time the user taps the model.

import { create } from "zustand";

export interface OnDeviceDownload {
  completed: number;
  total: number;
  hasFailed: boolean;
  // Stopped by the user, with the files so far kept: it carries on from them when resumed.
  isPaused: boolean;
  // What the native store said when the pull failed; it tells a full disk from damaged files.
  errorMessage?: string;
  // Free storage when it stopped for want of it: the space has to grow past this before a retry can work.
  freeBytesAtFailure?: number;
  // When this run began and how much it already had, which is what the time left is worked out from.
  startedAt: number;
  startCompleted: number;
}

interface OnDeviceDownloadsState {
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  // A pull is starting or starting again: it keeps what was already downloaded on screen.
  begin: (model: string) => void;
  setProgress: (model: string, completed: number, total: number) => void;
  setFailed: (model: string, errorMessage?: string, freeBytes?: number) => void;
  setPaused: (model: string) => void;
  clear: (model: string) => void;
}

function withEntry(
  state: OnDeviceDownloadsState,
  model: string,
  entry: OnDeviceDownload,
): { downloads: ReadonlyMap<string, OnDeviceDownload> } {
  const next = new Map(state.downloads);
  next.set(model, entry);
  return { downloads: next };
}

export const useOnDeviceDownloadsStore = create<OnDeviceDownloadsState>(
  (set) => ({
    downloads: new Map<string, OnDeviceDownload>(),
    begin: (model): void => {
      set((state) => {
        const previous = state.downloads.get(model);
        const completed = previous?.completed ?? 0;
        return withEntry(state, model, {
          completed,
          total: previous?.total ?? 0,
          hasFailed: false,
          isPaused: false,
          startedAt: Date.now(),
          startCompleted: completed,
        });
      });
    },
    setProgress: (model, completed, total): void => {
      set((state) => {
        const previous = state.downloads.get(model);
        // A cancelled or paused pull can still report one last event; it must not bring the row back to life.
        if (previous?.isPaused === true) return state;
        return withEntry(state, model, {
          completed,
          total,
          hasFailed: false,
          isPaused: false,
          startedAt: previous?.startedAt ?? Date.now(),
          startCompleted: previous?.startCompleted ?? completed,
        });
      });
    },
    setFailed: (model, errorMessage, freeBytes): void => {
      set((state) => {
        const previous = state.downloads.get(model);
        return withEntry(state, model, {
          completed: previous?.completed ?? 0,
          total: previous?.total ?? 0,
          hasFailed: true,
          isPaused: false,
          startedAt: previous?.startedAt ?? Date.now(),
          startCompleted: previous?.startCompleted ?? 0,
          ...(errorMessage === undefined ? {} : { errorMessage }),
          ...(freeBytes === undefined ? {} : { freeBytesAtFailure: freeBytes }),
        });
      });
    },
    setPaused: (model): void => {
      set((state) => {
        const previous = state.downloads.get(model);
        if (!previous) return state;
        return withEntry(state, model, { ...previous, hasFailed: false, isPaused: true });
      });
    },
    clear: (model): void => {
      set((state) => {
        const next = new Map(state.downloads);
        next.delete(model);
        return { downloads: next };
      });
    },
  }),
);
