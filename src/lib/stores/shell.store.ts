// The window's shell: whether the sidebar is out. Overlay or tiled is the device's call (useDevice().sidebar.mode), so
// it is never stored here; one store per window, made by createWindowStores.

import { createStore, useStore, type StoreApi } from "zustand";
import { useWindowStores } from "@/lib/contexts/WindowStoresContext";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";

export interface ShellState {
  // A drawer or overlay sidebar slid out over the page. A tiled sidebar ignores it.
  isSidebarOpen: boolean;
  // A tiled sidebar the person put away; DeviceProvider lays the pane out without it.
  isSidebarHidden: boolean;
  // Bumped to focus the chats search field (⌘F on a hardware keyboard).
  chatSearchFocusSignal: number;
  openSidebar: () => void;
  closeSidebar: () => void;
  setSidebarHidden: (isHidden: boolean) => void;
  focusChatSearch: () => void;
}

export type ShellStore = StoreApi<ShellState>;

export function createShellStore(): ShellStore {
  return createStore<ShellState>((set) => ({
    isSidebarOpen: false,
    isSidebarHidden: false,
    chatSearchFocusSignal: 0,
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
