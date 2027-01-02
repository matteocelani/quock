// MMKV-backed StateStorage adapter for `zustand/middleware/persist`. One MMKV instance per app (`quock.zustand`), keyed by each persisted store's `name` so collisions are impossible across stores.

import { createMMKV } from "react-native-mmkv";
import type { StateStorage } from "zustand/middleware";

// Shared instance keeps the on-disk file count to one; per-store separation comes from the persist `name`.
const mmkv = createMMKV({ id: "quock.zustand" });

const FILLER_KEY = "quock.filler";
// More than any file has left over after trim(), whatever the device's page size.
const FILLER_MIN_CHARS = 32_768;

// MMKV only appends, and in a file of its smallest size neither trim() nor clearAll() touches what was removed. A filler
// larger than the file makes it pack the kept values first and covers all that lay behind them. Throws when it cannot.
export function scrubRemovedPreferences(): void {
  mmkv.trim();
  mmkv.set(FILLER_KEY, " ".repeat(mmkv.byteSize * 2 + FILLER_MIN_CHARS));
  mmkv.remove(FILLER_KEY);
  mmkv.trim();
}

// Native MMKV calls can throw if the store is corrupt/inaccessible. The persist middleware reads these at
// startup, so an unguarded throw would crash the app on launch — degrade to "no persisted value" instead.
export const mmkvStorage: StateStorage = {
  getItem: (name: string): string | null => {
    try {
      return mmkv.getString(name) ?? null;
    } catch (err) {
      console.warn("mmkvStorage.getItem failed", err);
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      mmkv.set(name, value);
    } catch (err) {
      console.warn("mmkvStorage.setItem failed", err);
    }
  },
  removeItem: (name: string): void => {
    try {
      mmkv.remove(name);
    } catch (err) {
      console.warn("mmkvStorage.removeItem failed", err);
    }
  },
};
