// What the Mac's toolbar, menu bar, sidebar and Models view share: which list is up, and the download sheet. Volatile.

import { create } from "zustand";
import type { AppWindow } from "@/lib/stores/macWindow.store";

export type MacModelsSegment = "local" | "cloud";

export type MacModelsRowCommand = "details" | "delete";

interface MacModelsState {
  segment: MacModelsSegment;
  // The window the download sheet is open in.
  downloadWindow: AppWindow | null;
  // The sheet's name field, and the stopped download that name came from, which the new one replaces.
  downloadName: string;
  replacedPull: string | null;
  // The list a finished download appears in is on screen, so no toast has to say it.
  isLocalListShown: boolean;
  // Each increase puts the keyboard in the view's filter field (⌘F).
  filterFocusSignal: number;
  // What the menu bar asks of the selected row (⌘I, ⌘⌫); the view takes it and clears it.
  rowCommand: MacModelsRowCommand | null;
  // A row that can take one is selected.
  canCommandRow: boolean;
  setSegment: (segment: MacModelsSegment) => void;
  openDownload: (window: AppWindow) => void;
  editDownloadName: (name: string, pull: string, window: AppWindow) => void;
  setDownloadName: (downloadName: string) => void;
  // Only where it is open: a window going away must not close another's.
  closeDownload: (window: AppWindow) => void;
  setLocalListShown: (isLocalListShown: boolean) => void;
  focusFilter: () => void;
  setRowCommand: (rowCommand: MacModelsRowCommand | null) => void;
  setCanCommandRow: (canCommandRow: boolean) => void;
}

export const useMacModelsStore = create<MacModelsState>((set) => ({
  segment: "local",
  downloadWindow: null,
  downloadName: "",
  replacedPull: null,
  isLocalListShown: false,
  filterFocusSignal: 0,
  rowCommand: null,
  canCommandRow: false,
  setSegment: (segment): void => set({ segment }),
  openDownload: (downloadWindow): void => set({ downloadWindow, downloadName: "", replacedPull: null }),
  editDownloadName: (downloadName, replacedPull, downloadWindow): void => set({ downloadWindow, downloadName, replacedPull }),
  setDownloadName: (downloadName): void => set({ downloadName }),
  // The name stays until the next opening, so it does not vanish while the sheet fades.
  closeDownload: (window): void => set((s) => (s.downloadWindow === window ? { downloadWindow: null } : {})),
  setLocalListShown: (isLocalListShown): void => set({ isLocalListShown }),
  focusFilter: (): void => set((state) => ({ filterFocusSignal: state.filterFocusSignal + 1 })),
  setRowCommand: (rowCommand): void => set({ rowCommand }),
  setCanCommandRow: (canCommandRow): void => set({ canCommandRow }),
}));
