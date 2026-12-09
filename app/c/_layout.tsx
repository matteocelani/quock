// The drawer and the floating orbs live HERE, above the router. Inside a screen they died with it: picking a chat
// replaced the route, so the open drawer unmounted and a closed one took its place — a cut, not a transition.

import { Slot, useGlobalSearchParams, useSegments } from "expo-router";
import React, { useCallback, useEffect } from "react";
import { Keyboard, View } from "react-native";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { NotificationReplies } from "@/components/chat/NotificationReplies";
import { AppShell } from "@/components/layout/AppShell";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useIsSidebarOver, useShellStore } from "@/lib/stores/shell.store";
import { onKeyCommand } from "@/lib/composerIntake/composerIntake";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { asChatId, type ChatId } from "@/lib/types/ids";
import {
  addOpenedChatListener,
  takeOpenedChat,
} from "@/lib/notifications/answerNotification";

export default function ChatSectionLayout(): React.ReactElement {
  // Null on `/c`, the route that creates a chat and redirects: the orbs stay up through that moment rather than
  // blinking out of existence mid-animation.
  const { chatId: rawChatId } = useGlobalSearchParams<{ chatId?: string }>();
  const chatId: ChatId | null =
    rawChatId === undefined || rawChatId === "" ? null : asChatId(rawChatId);
  const isDrawerOpen = useShellStore((s) => s.isSidebarOpen);
  const openChatHistory = useShellStore((s) => s.openSidebar);
  const closeChatHistory = useShellStore((s) => s.closeSidebar);
  const setSidebarHidden = useShellStore((s) => s.setSidebarHidden);
  const isSidebarOver = useIsSidebarOver();
  const { sidebar } = useDevice();
  const isBeside = isSidebarBeside(sidebar.mode);
  const isModelPickerOpen = useOverlayStore((s) => s.open?.kind === "modelPicker");
  const isChatMenuOpen = useOverlayStore((s) => s.open?.kind === "chatMenu");
  const closeOverlay = useOverlayStore((s) => s.close);
  const closeModelPicker = useCallback((): void => closeOverlay("modelPicker"), [closeOverlay]);
  const closeChatMenu = useCallback((): void => closeOverlay("chatMenu"), [closeOverlay]);
  // Settings opens its own picker over itself, so this one steps aside while that page is on top.
  const isOverSettings = useSegments()[0] === "settings";
  // Sliding the drawer out ends editing, as the keyboard would cover the panel's foot; one beside the page does not.
  useEffect(() => {
    if (isSidebarOver) Keyboard.dismiss();
  }, [isSidebarOver]);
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
      {chatId !== null ? (
        <ChatActionsMenu isOpen={isChatMenuOpen} chatId={chatId} onClose={closeChatMenu} onDeleted={handleNewChat} />
      ) : null}
      {/* This belongs to the header, not to the screen: on `/c` the screen does not exist yet, and a sheet mounted
          there would leave the orbs raising a flag nobody renders — then fire it late on the next chat. */}
      <ModelPickerSheet
        isOpen={isModelPickerOpen && !isOverSettings}
        onClose={closeModelPicker}
        chatId={chatId}
      />
      {/* Above the router, so a Reply typed on a banner is sent whichever chat is open, or none. */}
      <NotificationReplies />
    </View>
  );
}
