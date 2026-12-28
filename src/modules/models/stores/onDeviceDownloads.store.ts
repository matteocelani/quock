// Pulls of on-device models in flight. Volatile by nature: what outlives the process is on disk, and the native store
// lists it at the next launch (`useCreateOnDeviceModel`).

import { create } from "zustand";
import { nextPace, startPace, type DownloadPace } from "@/modules/models/lib/downloadPace";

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
  // When this run got going (null before) and how much it already had: the time left is worked out from these, and
  // neither what was there before nor a slow start or a wait behind another download must pass for its speed.
  startedAt: number | null;
  startCompleted: number;
  // Missing until a run begins.
  pace?: DownloadPace;
}

interface OnDeviceDownloadsState {
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  // A pull is starting or starting again: it keeps what was already downloaded on screen.
  begin: (model: string) => void;
  setProgress: (model: string, completed: number, total: number) => void;
  setFailed: (model: string, errorMessage?: string, freeBytes?: number) => void;
  setPaused: (model: string) => void;
  // A download an earlier launch left unfinished: it stands as paused until something resumes it.
  restore: (model: string, completed: number, total: number) => void;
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
          startedAt: null,
          startCompleted: completed,
          pace: startPace(completed, Date.now()),
        });
      });
    },
    setProgress: (model, completed, total): void => {
      set((state) => {
        const previous = state.downloads.get(model);
        // A cancelled or paused pull can still report one last event; it must not bring the row back to life.
        if (previous?.isPaused === true) return state;
        // Fallen below where this run began, it starts over: nothing it got before says how fast it is.
        const isRunKept = previous !== undefined && completed >= previous.startCompleted;
        const startedAt = isRunKept ? previous.startedAt : null;
        const now = Date.now();
        const last = previous?.pace ?? startPace(previous?.completed ?? 0, now);
        const pace = nextPace(last, completed, now);
        const hasStepped = pace.steppedCompleted > last.steppedCompleted;
        const isGettingGoing = hasStepped && (startedAt === null || (pace.isMoving && !last.isMoving));
        return withEntry(state, model, {
          completed,
          total,
          hasFailed: false,
          isPaused: false,
          startedAt: isGettingGoing ? now : startedAt,
          startCompleted: isRunKept && !isGettingGoing ? previous.startCompleted : completed,
          pace,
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
          startedAt: previous?.startedAt ?? null,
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
    restore: (model, completed, total): void => {
      set((state) =>
        withEntry(state, model, {
          completed,
          total,
          hasFailed: false,
          isPaused: true,
          startedAt: null,
          startCompleted: completed,
        }),
      );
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
