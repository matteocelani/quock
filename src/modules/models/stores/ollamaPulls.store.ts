// Downloads through the Mac's Ollama, by model name. Volatile; `unfinishedPulls` carries the rest across launches.

import { create } from "zustand";
import { isMac } from "@/lib/device/idiom";
import { EMPTY_TALLY, type PullTally } from "@/modules/models/lib/pullTally";
import { readUnfinishedPulls } from "@/modules/models/lib/unfinishedPulls";

export type OllamaPullStatus =
  | "starting"
  | "running"
  | "verifying"
  | "paused"
  // Quock closed on it.
  | "stoppedByQuit"
  | "failed";

export type OllamaPullFailure =
  | "ollamaStopped"
  | "connectionLost"
  | "notFound"
  | "needsNewerOllama"
  | "needsMlx"
  | "diskFull"
  | "other";

export interface OllamaPull {
  model: string;
  status: OllamaPullStatus;
  tally: PullTally;
  failure: OllamaPullFailure | null;
  // The version the model asks for, when that is why it failed.
  neededVersion: string | null;
}

interface OllamaPullsState {
  pulls: ReadonlyMap<string, OllamaPull>;
  // The last model to finish, for the toast that offers it; `clearReady` once it was shown.
  readyModel: string | null;
  put: (pull: OllamaPull) => void;
  remove: (model: string, isReady?: boolean) => void;
  clearReady: () => void;
}

function leftByLastLaunch(): ReadonlyMap<string, OllamaPull> {
  if (!isMac()) return new Map();
  return new Map(
    readUnfinishedPulls().map(({ model, completed, total }) => {
      const fraction = total > 0 ? completed / total : null;
      const tally = { ...EMPTY_TALLY, completed, total, fraction };
      return [model, { model, status: "stoppedByQuit", tally, failure: null, neededVersion: null }];
    }),
  );
}

export const useOllamaPullsStore = create<OllamaPullsState>((set) => ({
  pulls: leftByLastLaunch(),
  readyModel: null,
  put: (pull): void => set((state) => ({ pulls: new Map(state.pulls).set(pull.model, pull) })),
  remove: (model, isReady = false): void =>
    set((state) => ({
      pulls: new Map([...state.pulls].filter(([name]) => name !== model)),
      readyModel: isReady ? model : state.readyModel,
    })),
  clearReady: (): void => set({ readyModel: null }),
}));
