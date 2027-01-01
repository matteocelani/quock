// What the parts of the Mac's windows ask of each other. Volatile.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

export type AppWindow = "main" | "models" | "settings";

interface MacWindowState {
  // From the window's bottom edge to the top of the composer, or of the jump button over it; 0 on a page without one,
  // where a toast sits lower.
  composerTop: number;
  setComposerTop: (composerTop: number) => void;
  // A reply's actions may lie right over the composer.
  isOverThread: boolean;
  setOverThread: (isOverThread: boolean) => void;
  // Bumped to put the caret in the composer.
  composerFocus: number;
  focusComposer: () => void;
  // Typed where nothing takes text; the composer on screen adds it to its own and sets it back to "".
  typedText: string;
  typeInComposer: (text: string) => void;
  takeTypedText: () => void;
  // The keyboard is in the chats list or its search: a chat opened from there must not take it away.
  sidebarFocus: "list" | "search" | null;
  setSidebarFocus: (sidebarFocus: "list" | "search" | null) => void;
  // The chat whose title is a field in the sidebar.
  renamingId: ChatId | null;
  setRenaming: (renamingId: ChatId | null) => void;
  // Over 0, a sheet has the window: the toolbar and the menus above it wait.
  openSheets: number;
  holdSheet: () => () => void;
  // Which window the person is in; "none" while Quock runs without one.
  frontWindow: AppWindow | "none";
  setFrontWindow: (frontWindow: AppWindow | "none") => void;
  // A closed window keeps its page and takes what was presented over it.
  openWindows: readonly AppWindow[];
  setOpenWindows: (openWindows: readonly AppWindow[]) => void;
}

export const isMainWindowOpen = (s: MacWindowState): boolean => s.openWindows.includes("main");

export const useMacWindowStore = create<MacWindowState>((set) => ({
  composerTop: 0,
  setComposerTop: (composerTop): void => set({ composerTop }),
  isOverThread: false,
  setOverThread: (isOverThread): void => set({ isOverThread }),
  composerFocus: 0,
  focusComposer: (): void => set((s) => ({ composerFocus: s.composerFocus + 1 })),
  typedText: "",
  typeInComposer: (text): void => set((s) => ({ typedText: s.typedText + text, composerFocus: s.composerFocus + 1 })),
  takeTypedText: (): void => set({ typedText: "" }),
  sidebarFocus: null,
  setSidebarFocus: (sidebarFocus): void => set({ sidebarFocus }),
  renamingId: null,
  setRenaming: (renamingId): void => set({ renamingId }),
  openSheets: 0,
  holdSheet: (): (() => void) => {
    set((s) => ({ openSheets: s.openSheets + 1 }));
    return (): void => set((s) => ({ openSheets: s.openSheets - 1 }));
  },
  frontWindow: "main",
  setFrontWindow: (frontWindow): void => set({ frontWindow }),
  openWindows: ["main"],
  setOpenWindows: (openWindows): void => set({ openWindows }),
}));
