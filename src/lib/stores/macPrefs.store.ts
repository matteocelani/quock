// What the Mac window remembers for itself. Kept apart from the settings store, so what iPhone, iPad and Android write
// to storage does not change.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";

// Point sizes of a reply (⌘+ and ⌘−); the thread and the composer follow, the rest of the window does not.
export const MAC_TEXT_SIZES = [13, 14, 16, 18, 21] as const;
export type MacTextSize = (typeof MAC_TEXT_SIZES)[number];
export const MAC_DEFAULT_TEXT_SIZE: MacTextSize = 14;

// The panes of the Settings window, which opens on the last one used.
export type MacSettingsPane = "general" | "ollama" | "memory" | "textActions" | "privacy";

interface MacPrefsState {
  textSize: MacTextSize;
  settingsPane: MacSettingsPane;
  setTextSize: (textSize: MacTextSize) => void;
  setSettingsPane: (settingsPane: MacSettingsPane) => void;
}

export const useMacPrefsStore = create<MacPrefsState>()(
  persist(
    (set) => ({
      textSize: MAC_DEFAULT_TEXT_SIZE,
      settingsPane: "general",
      setTextSize: (textSize): void => {
        set({ textSize });
      },
      setSettingsPane: (settingsPane): void => {
        set({ settingsPane });
      },
    }),
    {
      name: "quock.mac",
      storage: createJSONStorage(() => mmkvStorage),
      version: 1,
      partialize: ({ textSize, settingsPane }) => ({ textSize, settingsPane }),
    },
  ),
);

// The next size up or down, or null at the end of the scale.
export function macTextStep(from: MacTextSize, step: 1 | -1): MacTextSize | null {
  return MAC_TEXT_SIZES[MAC_TEXT_SIZES.indexOf(from) + step] ?? null;
}

// How much larger than drawn the thread's text is; 1 at the default size, and always 1 off the Mac.
export function useMacTextScale(): number {
  return useMacPrefsStore((s) => s.textSize) / MAC_DEFAULT_TEXT_SIZE;
}
