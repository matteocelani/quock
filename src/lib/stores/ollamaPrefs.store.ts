// What the Mac app remembers about the Ollama beside it. Kept apart from the settings store, so what iPhone, iPad and
// Android write to storage does not change.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { OLLAMA_DEFAULT_ADDRESS } from "@/lib/ollama/constants";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";

// Who answers cloud models: the Mac's Ollama with its account, or ollama.com with Quock's own sign-in.
export type CloudBackend = "ollama" | "direct";

interface OllamaPrefsState {
  address: string;
  hasSeenOllama: boolean;
  // Null until Ollama was found or the person signed in to Ollama Cloud from Quock, whichever came first.
  cloudBackend: CloudBackend | null;
  // "Use the Ollama on this Mac?" is asked once.
  hasOfferedOllama: boolean;
  // The cloud switch as Ollama last told it. Remembered, so quitting Ollama never opens the cloud it had closed.
  isCloudOff: boolean;
  // Ollama came as the app, not from a command line: only then does a missing app say that Ollama is gone.
  hadApp: boolean;
  // Whose chats are on screen while nobody is signed in.
  lastAccountId: string | null;
  setAddress: (address: string) => void;
  setCloudBackend: (cloudBackend: CloudBackend | null) => void;
  setHasOfferedOllama: () => void;
  setCloudOff: (isCloudOff: boolean) => void;
  setHadApp: (hadApp: boolean) => void;
  setLastAccountId: (accountId: string | null) => void;
  // Ollama answered. The first backend to appear is taken without a question; a later one never replaces it.
  noteSeen: () => void;
}

export const useOllamaPrefsStore = create<OllamaPrefsState>()(
  persist(
    (set) => ({
      address: OLLAMA_DEFAULT_ADDRESS,
      hasSeenOllama: false,
      cloudBackend: null,
      hasOfferedOllama: false,
      isCloudOff: false,
      hadApp: false,
      lastAccountId: null,
      setAddress: (address): void => {
        set({ address });
      },
      setCloudBackend: (cloudBackend): void => {
        set({ cloudBackend });
      },
      setHasOfferedOllama: (): void => {
        set({ hasOfferedOllama: true });
      },
      setCloudOff: (isCloudOff): void => {
        set({ isCloudOff });
      },
      setHadApp: (hadApp): void => {
        set({ hadApp });
      },
      setLastAccountId: (lastAccountId): void => {
        set({ lastAccountId });
      },
      noteSeen: (): void => {
        set((state) => ({ hasSeenOllama: true, cloudBackend: state.cloudBackend ?? "ollama" }));
      },
    }),
    {
      name: "quock.ollama",
      storage: createJSONStorage(() => mmkvStorage),
      version: 1,
      partialize: ({ address, hasSeenOllama, cloudBackend, hasOfferedOllama, isCloudOff, hadApp, lastAccountId }) => ({
        address,
        hasSeenOllama,
        cloudBackend,
        hasOfferedOllama,
        isCloudOff,
        hadApp,
        lastAccountId,
      }),
    },
  ),
);
