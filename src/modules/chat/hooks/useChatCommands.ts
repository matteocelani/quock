// The chat commands in one table. New Chat, Search Chats and Settings run the same from the header, the drawer, a
// hardware keyboard and, later, the Mac menu bar; a chat's own commands name the items of its row and More menus.

import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import { Keyboard } from "react-native";
import { timingsNamed } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import { useShellStore, useShellStoreApi } from "@/lib/stores/shell.store";
import type { ChatId } from "@/lib/types/ids";
import { useNotifyAsk } from "@/modules/chat/hooks/useNotifyAsk";
import type { SearchHitTarget } from "@/modules/chat/types";

export type AppCommandId = "newChat" | "searchChats" | "openSettings";
export type ChatItemCommandId = "share" | "rename" | "pin" | "unpin" | "delete";

export interface ChatCommandSpec {
  label: string;
  // The hardware keyboard's chord, as a menu bar prints it.
  shortcut?: string;
  isDestructive?: boolean;
}

export const CHAT_COMMANDS: Record<AppCommandId | ChatItemCommandId, ChatCommandSpec> = {
  newChat: { label: "New Chat", shortcut: "⌘N" },
  searchChats: { label: "Search Chats", shortcut: "⌘F" },
  openSettings: { label: "Settings…" },
  share: { label: "Share…" },
  rename: { label: "Rename…" },
  pin: { label: "Pin" },
  unpin: { label: "Unpin" },
  delete: { label: "Delete Chat", isDestructive: true },
};

export interface ChatCommands {
  newChat: () => void;
  selectChat: (chatId: ChatId, hit?: SearchHitTarget) => void;
  searchChats: () => void;
  openSettings: () => void;
  run: (command: AppCommandId) => void;
}

// `currentChatId` is the chat on screen, null on `/c` while a new one is being made.
export function useChatCommands(currentChatId: ChatId | null): ChatCommands {
  const router = useRouter();
  const shell = useShellStoreApi();
  const openSidebar = useShellStore((s) => s.openSidebar);
  const closeSidebar = useShellStore((s) => s.closeSidebar);
  const focusChatSearch = useShellStore((s) => s.focusChatSearch);
  const setSidebarHidden = useShellStore((s) => s.setSidebarHidden);
  const isBeside = isSidebarBeside(useDevice().sidebar.mode);
  const askToNotify = useNotifyAsk();
  // Navigate first, then close: the new chat mounts behind a panel that still covers the screen, so the slide reveals
  // it already loaded instead of swapping it under the user's eyes.
  const selectChat = useCallback(
    (chatId: ChatId, hit?: SearchHitTarget): void => {
      askToNotify(currentChatId);
      // The drawer's search keyboard would outlive the drawer and cover the composer, which lifts only for its own field.
      Keyboard.dismiss();
      router.replace(
        hit === undefined
          ? `/c/${chatId}`
          : {
              pathname: "/c/[chatId]",
              params: { chatId, messageId: String(hit.messageId), ...(hit.query !== "" ? { q: hit.query } : {}) },
            },
      );
      closeSidebar();
    },
    [askToNotify, closeSidebar, currentChatId, router],
  );
  const newChat = useCallback((): void => {
    askToNotify(currentChatId);
    Keyboard.dismiss();
    router.replace("/c");
    closeSidebar();
  }, [askToNotify, closeSidebar, currentChatId, router]);
  // Search waits for a drawer to finish opening, whose arrival puts every keyboard away; a sidebar beside the page
  // is already there, so it only comes back if hidden.
  const searchChats = useCallback((): void => {
    if (isBeside) setSidebarHidden(false);
    if (isBeside || shell.getState().isSidebarOpen) {
      focusChatSearch();
      return;
    }
    openSidebar();
    setTimeout(focusChatSearch, timingsNamed.drawerOpen);
  }, [focusChatSearch, isBeside, openSidebar, setSidebarHidden, shell]);
  const openSettings = useCallback((): void => {
    // The header's profile orb shows while the empty composer may hold focus; the keyboard must not ride over Settings.
    Keyboard.dismiss();
    router.push("/settings");
  }, [router]);
  const run = useCallback(
    (command: AppCommandId): void => {
      if (command === "newChat") newChat();
      else if (command === "searchChats") searchChats();
      else openSettings();
    },
    [newChat, openSettings, searchChats],
  );
  return useMemo<ChatCommands>(
    () => ({ newChat, selectChat, searchChats, openSettings, run }),
    [newChat, openSettings, run, searchChats, selectChat],
  );
}
