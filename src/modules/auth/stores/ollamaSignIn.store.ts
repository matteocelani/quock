// A sign-in to the Mac's Ollama that is waiting for the browser. Volatile: closing Quock ends the wait, not the sign-in.

import { create } from "zustand";

export type OllamaSignInPhase = "idle" | "opening" | "waiting" | "failed";

interface OllamaSignInState {
  phase: OllamaSignInPhase;
  signinUrl: string | null;
  setPhase: (phase: OllamaSignInPhase, signinUrl?: string | null) => void;
}

export const useOllamaSignInStore = create<OllamaSignInState>((set) => ({
  phase: "idle",
  signinUrl: null,
  setPhase: (phase, signinUrl = null): void => set({ phase, signinUrl }),
}));
