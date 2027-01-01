// What the Mac's menu bar and Models window share: which list is up, and the download sheet. Volatile.

import { create } from "zustand";
import type { AppWindow } from "@/lib/stores/macWindow.store";

export type MacModelsSegment = "local" | "cloud";

export type MacModelsRowCommand = "details" | "delete";

// One window's download sheet. The name stays until the next opening, so it does not vanish while the sheet fades.
interface DownloadSheet {
  isOpen: boolean;
  name: string;
  // The stopped download the name came from, which the new one replaces.
  replacedPull: string | null;
}

interface MacModelsState {
  segment: MacModelsSegment;
  // Each window has its own, so opening one leaves what is typed in the other.
  downloads: Readonly<Record<AppWindow, DownloadSheet>>;
  // The list a finished download appears in is on screen, so no toast has to say it.
  isLocalListShown: boolean;
  // Each increase puts the keyboard in the view's filter field (⌘F), which is there only over a table.
  filterFocusSignal: number;
  hasFilter: boolean;
  // What the menu bar asks of the selected row (⌘I, ⌘⌫); the view takes it and clears it.
  rowCommand: MacModelsRowCommand | null;
  // A row that can take one is selected.
  canCommandRow: boolean;
  setSegment: (segment: MacModelsSegment) => void;
  openDownload: (window: AppWindow) => void;
  editDownloadName: (name: string, pull: string, window: AppWindow) => void;
  setDownloadName: (name: string, window: AppWindow) => void;
  closeDownload: (window: AppWindow) => void;
  setLocalListShown: (isLocalListShown: boolean) => void;
  focusFilter: () => void;
  setHasFilter: (hasFilter: boolean) => void;
  setRowCommand: (rowCommand: MacModelsRowCommand | null) => void;
  setCanCommandRow: (canCommandRow: boolean) => void;
}

const CLOSED: DownloadSheet = { isOpen: false, name: "", replacedPull: null };

const withDownload =
  (window: AppWindow, change: Partial<DownloadSheet>) =>
  ({ downloads }: MacModelsState): Partial<MacModelsState> => ({
    downloads: { ...downloads, [window]: { ...downloads[window], ...change } },
  });

export const useMacModelsStore = create<MacModelsState>((set) => ({
  segment: "local",
  downloads: { main: CLOSED, models: CLOSED, settings: CLOSED },
  isLocalListShown: false,
  filterFocusSignal: 0,
  hasFilter: false,
  rowCommand: null,
  canCommandRow: false,
  setSegment: (segment): void => set({ segment }),
  openDownload: (window): void => set(withDownload(window, { ...CLOSED, isOpen: true })),
  editDownloadName: (name, replacedPull, window): void => set(withDownload(window, { isOpen: true, name, replacedPull })),
  setDownloadName: (name, window): void => set(withDownload(window, { name })),
  closeDownload: (window): void => set(withDownload(window, { isOpen: false })),
  setLocalListShown: (isLocalListShown): void => set({ isLocalListShown }),
  focusFilter: (): void => set((state) => ({ filterFocusSignal: state.filterFocusSignal + 1 })),
  setHasFilter: (hasFilter): void => set({ hasFilter }),
  setRowCommand: (rowCommand): void => set({ rowCommand }),
  setCanCommandRow: (canCommandRow): void => set({ canCommandRow }),
}));
