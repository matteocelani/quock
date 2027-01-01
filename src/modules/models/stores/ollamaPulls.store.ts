// Downloads through the Mac's Ollama, by model name. Volatile; `unfinishedPulls` carries the rest across launches.

import { create } from "zustand";
import { isMac } from "@/lib/device/idiom";
import { EMPTY_TALLY, type PullTally } from "@/modules/models/lib/pullTally";
import { readUnfinishedPulls, statusAtLaunch } from "@/modules/models/lib/unfinishedPulls";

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

export interface ReadyModel {
  model: string;
  // False for an embedding model, which is in none of Quock's lists.
  canChat: boolean;
}

interface OllamaPullsState {
  pulls: ReadonlyMap<string, OllamaPull>;
  // The last model to finish, as Ollama lists it, for the toast or the row that shows it.
  ready: ReadyModel | null;
  // The last download to fail, until it was told.
  failedModel: string | null;
  put: (pull: OllamaPull) => void;
  remove: (model: string) => void;
  setReady: (ready: ReadyModel) => void;
  clearReady: () => void;
  clearFailed: () => void;
}

function leftByLastLaunch(): ReadonlyMap<string, OllamaPull> {
  if (!isMac()) return new Map();
  return new Map(
    readUnfinishedPulls().map((left) => {
      const { model, completed, total, failure = null, neededVersion = null } = left;
      const fraction = total > 0 ? completed / total : null;
      const tally = { ...EMPTY_TALLY, completed, total, fraction };
      return [model, { model, status: statusAtLaunch(left), tally, failure, neededVersion }];
    }),
  );
}

export const useOllamaPullsStore = create<OllamaPullsState>((set) => ({
  pulls: leftByLastLaunch(),
  ready: null,
  failedModel: null,
  put: (pull): void =>
    set((state) => ({
      pulls: new Map(state.pulls).set(pull.model, pull),
      ...(pull.status === "failed" ? { failedModel: pull.model } : {}),
    })),
  remove: (model): void => set((state) => ({ pulls: new Map([...state.pulls].filter(([name]) => name !== model)) })),
  setReady: (ready): void => set({ ready }),
  clearReady: (): void => set({ ready: null }),
  clearFailed: (): void => set({ failedModel: null }),
}));
