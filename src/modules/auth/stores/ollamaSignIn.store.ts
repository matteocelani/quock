// A sign-in to the Mac's Ollama that is waiting for the browser. Volatile: closing Quock ends the wait, not the sign-in.

import { create } from "zustand";

export type OllamaSignInPhase = "idle" | "opening" | "waiting" | "failed";

interface OllamaSignInState {
  phase: OllamaSignInPhase;
  signinUrl: string | null;
  setPhase: (phase: OllamaSignInPhase, signinUrl?: string | null) => void;
  // The sign-in asked for goes around an Ollama that is gone. Stored as the choice only once it has an account.
  isDirect: boolean;
  setDirect: (isDirect: boolean) => void;
  // The person said to turn the cloud on in Quock, past a switch no Ollama is there to answer for.
  isTurningCloudOn: boolean;
  setTurningCloudOn: (isTurningCloudOn: boolean) => void;
  // Grows when someone who wants to sign in has to answer first whether to follow Ollama to another account.
  accountQuestions: number;
  askAboutAccount: () => void;
}

export const useOllamaSignInStore = create<OllamaSignInState>((set) => ({
  phase: "idle",
  signinUrl: null,
  setPhase: (phase, signinUrl = null): void => set({ phase, signinUrl }),
  isDirect: false,
  setDirect: (isDirect): void => set({ isDirect }),
  isTurningCloudOn: false,
  setTurningCloudOn: (isTurningCloudOn): void => set({ isTurningCloudOn }),
  accountQuestions: 0,
  askAboutAccount: (): void => set((s) => ({ accountQuestions: s.accountQuestions + 1 })),
}));
