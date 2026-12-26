// Every downloaded model name this phone has ever held. A chat stores only a name, so a removed model must stay known
// as local: forgetting it would send the chat's next message to a cloud model of the same name.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";

interface LocalModelNamesState {
  names: string[];
  remember: (names: readonly string[]) => void;
}

export const useLocalModelNamesStore = create<LocalModelNamesState>()(
  persist(
    (set, get) => ({
      names: [],
      remember: (names): void => {
        const known = get().names;
        const added = names.filter((name) => !known.includes(name));
        if (added.length > 0) set({ names: [...known, ...added] });
      },
    }),
    {
      name: "quock.localModelNames",
      storage: createJSONStorage(() => mmkvStorage),
      version: 1,
      partialize: (state) => ({ names: state.names }),
    },
  ),
);
