// The drawer and the floating orbs live HERE, above the router. Inside a screen they died with it: picking a chat
// replaced the route, so the open drawer unmounted and a closed one took its place — a cut, not a transition.

import { Slot, useGlobalSearchParams, useSegments } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Keyboard, View } from "react-native";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { NotificationReplies } from "@/components/chat/NotificationReplies";
import { AppShell } from "@/components/layout/AppShell";
import { MacChatSection } from "@/components/mac/MacChatSection";
import { useDevice } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useIsSidebarOver, useShellStore, useShellStoreApi } from "@/lib/stores/shell.store";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { usePreloadSettings } from "@/modules/chat/hooks/usePreloadSettings";
import { useSweepLeftoverFiles } from "@/modules/chat/hooks/useSweepLeftoverFiles";
import { asChatId, type ChatId } from "@/lib/types/ids";
import {
  addOpenedChatListener,
  takeOpenedChat,
} from "@/lib/notifications/answerNotification";

function ChatSectionLayout(): React.ReactElement {
  // Null on `/c`, the route that creates a chat and redirects: the orbs stay up through that moment rather than
  // blinking out of existence mid-animation.
  const { chatId: rawChatId } = useGlobalSearchParams<{ chatId?: string }>();
  const routeChatId: ChatId | null =
    rawChatId === undefined || rawChatId === "" ? null : asChatId(rawChatId);
  // Settings on top keeps its own page: the key commands below leave it alone.
  const isOverSettings = useSegments()[0] === "settings";
  // The route names no chat under Settings, which on regular width leaves the open one in sight behind its card.
  const [chatId, setChatId] = useState<ChatId | null>(routeChatId);
  if (!isOverSettings && chatId !== routeChatId) setChatId(routeChatId);
  const isDrawerOpen = useShellStore((s) => s.isSidebarOpen);
  const openChatHistory = useShellStore((s) => s.openSidebar);
  const closeChatHistory = useShellStore((s) => s.closeSidebar);
  const setSidebarHidden = useShellStore((s) => s.setSidebarHidden);
  const isSidebarOver = useIsSidebarOver();
  const shell = useShellStoreApi();
  const { sidebar } = useDevice();
  const isBeside = isSidebarBeside(sidebar.mode);
  const closeOverlay = useOverlayStore((s) => s.close);
  const closeModelPicker = useCallback((): void => closeOverlay("modelPicker"), [closeOverlay]);
  const closeChatMenu = useCallback((): void => closeOverlay("chatMenu"), [closeOverlay]);
  usePreloadSettings();
  useSweepLeftoverFiles();
  // Sliding the drawer out ends editing, as the keyboard would cover the panel's foot; one beside the page does not.
  // Closing it ends its search's, or that keyboard would stay up over the page; turned into a sidebar beside it, it stays.
  useEffect(() => {
    if (!isSidebarOver) return;
    Keyboard.dismiss();
    return () => {
      if (!shell.getState().isSidebarOpen) Keyboard.dismiss();
    };
  }, [isSidebarOver, shell]);
  // Beside the page there is nothing to slide out: a request to open (or one left from the overlay) shows the sidebar.
  useEffect(() => {
    if (!isBeside || !isDrawerOpen) return;
    setSidebarHidden(false);
    closeChatHistory();
  }, [isBeside, isDrawerOpen, setSidebarHidden, closeChatHistory]);
  const handleOpenChange = useCallback(
    (shouldOpen: boolean): void => {
      if (shouldOpen) openChatHistory();
      else closeChatHistory();
    },
    [openChatHistory, closeChatHistory],
  );
  const commands = useChatCommands(chatId);
  const { selectChat: handleSelectChat, newChat: handleNewChat } = commands;
  // A tap while Quock is still running. The tap that launches it is taken by `/c` instead, before it makes a new chat.
  // A sheet left open would cover the answer, and the model picker would retarget the tapped chat under the user.
  useEffect(
    () =>
      addOpenedChatListener(() => {
        void takeOpenedChat().then((opened) => {
          if (opened === null) return;
          closeModelPicker();
          closeChatMenu();
          // An empty query opens at the reply without marking a search term in it.
          handleSelectChat(opened.chatId, opened.messageId === null ? undefined : { messageId: opened.messageId, query: "" });
        });
      }),
    [closeModelPicker, closeChatMenu, handleSelectChat],
  );
  // ⌘N and ⌘F from a hardware keyboard; Settings on top keeps its own page.
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (isOverSettings || command === "stopReply") return;
        commands.run(command);
      }),
    [commands, isOverSettings],
  );
  return (
    <View className="flex-1 bg-background">
      <AppShell
        isSidebarOpen={isDrawerOpen}
        onSidebarOpenChange={handleOpenChange}
        sidebar={
          <ChatHistoryPanel
            onClose={closeChatHistory}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            {...(chatId !== null ? { currentChatId: chatId } : {})}
          />
        }
      >
        <Slot />
        <ChatHeader chatId={chatId} onNewChat={handleNewChat} />
      </AppShell>
      {/* Above the router, so a Reply typed on a banner is sent whichever chat is open, or none. */}
      <NotificationReplies />
    </View>
  );
}

// The Mac's main window has a section of its own; no other build carries it.
export default IS_MAC_BUILD ? MacChatSection : ChatSectionLayout;
