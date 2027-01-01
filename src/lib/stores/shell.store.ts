// The window's shell: whether the sidebar is out and which chat is open. Overlay or tiled is the device's call
// (useDevice().sidebar.mode), so it is never stored here; one store per window, made by createWindowStores.

import { createStore, useStore, type StoreApi } from "zustand";
import { useWindowStores } from "@/lib/contexts/WindowStoresContext";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import type { ChatId } from "@/lib/types/ids";

export interface ShellState {
  // A drawer or overlay sidebar slid out over the page. A tiled sidebar ignores it.
  isSidebarOpen: boolean;
  // A tiled sidebar the person put away; DeviceProvider lays the pane out without it.
  isSidebarHidden: boolean;
  // Bumped to focus the chats search field (⌘F on a hardware keyboard).
  chatSearchFocusSignal: number;
  // The chat this window shows, written by its route while mounted: a reply finishing in any other chat is unseen.
  activeChatId: ChatId | null;
  openSidebar: () => void;
  closeSidebar: () => void;
  setSidebarHidden: (isHidden: boolean) => void;
  focusChatSearch: () => void;
  // The field took the focus it was asked for, so one that mounts later does not take it again.
  answerChatSearch: () => void;
  setActiveChat: (chatId: ChatId | null) => void;
  // Back to a fresh window, for the dev previews that must not inherit the last one's shell.
  reset: () => void;
}

export type ShellStore = StoreApi<ShellState>;

type ShellData = Pick<ShellState, "isSidebarOpen" | "isSidebarHidden" | "chatSearchFocusSignal" | "activeChatId">;

const INITIAL_SHELL: ShellData = {
  isSidebarOpen: false,
  isSidebarHidden: false,
  chatSearchFocusSignal: 0,
  activeChatId: null,
};

export function createShellStore(): ShellStore {
  return createStore<ShellState>((set) => ({
    ...INITIAL_SHELL,
    reset: (): void => {
      set(INITIAL_SHELL);
    },
    openSidebar: (): void => {
      set({ isSidebarOpen: true });
    },
    closeSidebar: (): void => {
      set({ isSidebarOpen: false });
    },
    setSidebarHidden: (isHidden): void => {
      set({ isSidebarHidden: isHidden });
    },
    focusChatSearch: (): void => {
      set((s) => ({ chatSearchFocusSignal: s.chatSearchFocusSignal + 1 }));
    },
    answerChatSearch: (): void => {
      set({ chatSearchFocusSignal: 0 });
    },
    setActiveChat: (chatId): void => {
      set({ activeChatId: chatId });
    },
  }));
}

export function useShellStore<T>(selector: (state: ShellState) => T): T {
  return useStore(useWindowStores().shell, selector);
}

// For reads inside callbacks that must see the latest value without subscribing.
export function useShellStoreApi(): ShellStore {
  return useWindowStores().shell;
}

// A drawer or overlay sidebar slid out over the content. Beside the content the sidebar never covers it, so the
// keyboard, the field return and the picker's target behave as if it were closed.
export function useIsSidebarOver(): boolean {
  const isOpen = useShellStore((s) => s.isSidebarOpen);
  const { mode } = useDevice().sidebar;
  return isOpen && !isSidebarBeside(mode);
}

// Whether the sidebar is on screen: beside the content unless hidden, over it only while open.
export function useIsSidebarShown(): boolean {
  const isOpen = useShellStore((s) => s.isSidebarOpen);
  const { mode, isHidden } = useDevice().sidebar;
  return isSidebarBeside(mode) ? !isHidden : isOpen;
}
