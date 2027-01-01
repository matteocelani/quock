// Live state of the Ollama on this Mac: whether it answers, and whose account it holds. Volatile, and idle off the Mac.

import { create } from "zustand";
import type { User } from "@/gotypes";

export type OllamaPhase = "unknown" | "running" | "stopped" | "tooOld" | "refused";

// "differs": Ollama is signed in to an account other than the one whose chats are on screen.
export type OllamaAccountStatus = "unknown" | "signedIn" | "signedOut" | "differs" | "unavailable";

interface OllamaState {
  phase: OllamaPhase;
  version: string | null;
  // When the first look began, so a quick answer shows nothing at all.
  checkingSince: number | null;
  // When the person last asked for the Ollama app to open, until it answers.
  openedAt: number | null;
  // Null until the native side has looked for the app.
  isAppInstalled: boolean | null;
  isCloudOff: boolean;
  accountStatus: OllamaAccountStatus;
  user: User | null;
  otherUser: User | null;
  // Set when Ollama starts answering and when it refused a request for want of an account.
  needsAccountCheck: boolean;
  applyProbe: (probe: Partial<Pick<OllamaState, "phase" | "version" | "isCloudOff">>) => void;
  setChecking: (now: number) => void;
  setOpened: (now: number | null) => void;
  setAppInstalled: (isAppInstalled: boolean) => void;
  setAccount: (status: OllamaAccountStatus, user?: User | null, otherUser?: User | null) => void;
  requestAccountCheck: () => void;
  reset: () => void;
}

const INITIAL = {
  phase: "unknown",
  version: null,
  checkingSince: null,
  openedAt: null,
  isCloudOff: false,
  accountStatus: "unknown",
  user: null,
  otherUser: null,
  needsAccountCheck: false,
} as const;

export const useOllamaStore = create<OllamaState>((set) => ({
  ...INITIAL,
  isAppInstalled: null,
  applyProbe: (probe): void =>
    set((state) => {
      const isBack = probe.phase === "running" && state.phase !== "running";
      return {
        ...probe,
        openedAt: probe.phase === "running" ? null : state.openedAt,
        needsAccountCheck: state.needsAccountCheck || isBack,
      };
    }),
  setChecking: (now): void => set((state) => ({ checkingSince: state.checkingSince ?? now })),
  setOpened: (openedAt): void => set({ openedAt }),
  setAppInstalled: (isAppInstalled): void => set({ isAppInstalled }),
  setAccount: (accountStatus, user = null, otherUser = null): void =>
    set({ accountStatus, user, otherUser, needsAccountCheck: false }),
  requestAccountCheck: (): void => set({ needsAccountCheck: true }),
  // Another address is another Ollama: nothing known about the old one holds.
  reset: (): void => set(INITIAL),
}));
