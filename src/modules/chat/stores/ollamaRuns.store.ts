// Replies the models on this Mac are writing or are about to write, oldest first. Ollama serves one request per model
// at a time, so a later one for the same model waits. Volatile, and always empty off the Mac.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

export interface OllamaRun {
  id: number;
  chatId: ChatId;
  model: string;
  startedAt: number;
  // The model was not in memory when the reply was asked for, and no word has arrived since.
  isLoading: boolean;
  hasAnswered: boolean;
}

interface OllamaRunsState {
  runs: readonly OllamaRun[];
  begin: (chatId: ChatId, model: string) => number;
  noteLoading: (id: number) => void;
  noteAnswer: (id: number) => void;
  end: (id: number) => void;
}

let nextId = 1;

export const useOllamaRunsStore = create<OllamaRunsState>((set) => {
  const patch = (id: number, fields: Partial<OllamaRun>): void =>
    set((s) => ({ runs: s.runs.map((run) => (run.id === id ? { ...run, ...fields } : run)) }));
  return {
    runs: [],
    begin: (chatId, model): number => {
      const id = nextId++;
      const run: OllamaRun = { id, chatId, model, startedAt: Date.now(), isLoading: false, hasAnswered: false };
      set((s) => ({ runs: [...s.runs, run] }));
      return id;
    },
    noteLoading: (id): void => patch(id, { isLoading: true }),
    noteAnswer: (id): void => patch(id, { isLoading: false, hasAnswered: true }),
    end: (id): void => set((s) => ({ runs: s.runs.filter((run) => run.id !== id) })),
  };
});
