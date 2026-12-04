// The drawer and the floating orbs live HERE, above the router. Inside a screen they died with it: picking a chat
// replaced the route, so the open drawer unmounted and a closed one took its place — a cut, not a transition.

import { Slot, useGlobalSearchParams, useRouter, useSegments } from "expo-router";
import React, { useCallback, useEffect } from "react";
import { Keyboard, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { NotificationReplies } from "@/components/chat/NotificationReplies";
import { Drawer } from "@/components/layout/Drawer";
import { useUIStore } from "@/lib/stores/ui.store";
import { onKeyCommand } from "@/lib/composerIntake/composerIntake";
import { timingsNamed } from "@/lib/design/tokens";
import { useNotifyAsk } from "@/modules/chat/hooks/useNotifyAsk";
import { asChatId, type ChatId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";
import {
  addOpenedChatListener,
  takeOpenedChat,
} from "@/lib/notifications/answerNotification";

export default function ChatSectionLayout(): React.ReactElement {
  const router = useRouter();
  // Null on `/c`, the route that creates a chat and redirects: the orbs stay up through that moment rather than
  // blinking out of existence mid-animation.
  const { chatId: rawChatId } = useGlobalSearchParams<{ chatId?: string }>();
  const chatId: ChatId | null =
    rawChatId === undefined || rawChatId === "" ? null : asChatId(rawChatId);
  // One value for the whole choreography: the page travels on it and the header's icon reads it, so a drag can never
  // move one without the other. 0 closed, 1 open.
  const drawerProgress = useSharedValue<number>(0);
  const isDrawerOpen = useUIStore((s) => s.chatHistoryOpen);
  const modelPickerOpen = useUIStore((s) => s.modelPickerOpen);
  // Settings opens its own picker over itself, so this one steps aside while that page is on top.
  const isOverSettings = useSegments()[0] === "settings";
  const closeModelPicker = useUIStore((s) => s.closeModelPicker);
  const chatMenuOpen = useUIStore((s) => s.chatMenuOpen);
  const closeChatMenu = useUIStore((s) => s.closeChatMenu);
  const openChatHistory = useUIStore((s) => s.openChatHistory);
  const closeChatHistory = useUIStore((s) => s.closeChatHistory);
  // Opening the drawer ends editing, as a sidebar does: the composer's keyboard would cover the panel's foot.
  useEffect(() => {
    if (isDrawerOpen) Keyboard.dismiss();
  }, [isDrawerOpen]);
  const handleOpenChange = useCallback(
    (shouldOpen: boolean): void => {
      if (shouldOpen) openChatHistory();
      else closeChatHistory();
    },
    [openChatHistory, closeChatHistory],
  );
  // Navigate FIRST, then close: the new chat mounts behind a panel that still covers the screen, so the slide reveals
  // it already loaded instead of revealing the old one and swapping under the user's eyes.
  const askToNotify = useNotifyAsk();
  const handleSelectChat = useCallback(
    (selectedId: ChatId, hit?: SearchHitTarget): void => {
      askToNotify(chatId);
      router.replace(
        hit === undefined
          ? `/c/${selectedId}`
          : {
              pathname: "/c/[chatId]",
              params: { chatId: selectedId, messageId: String(hit.messageId), ...(hit.query !== "" ? { q: hit.query } : {}) },
            },
      );
      closeChatHistory();
    },
    [router, closeChatHistory, askToNotify, chatId],
  );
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
  const handleNewChat = useCallback((): void => {
    askToNotify(chatId);
    router.replace("/c");
    closeChatHistory();
  }, [router, closeChatHistory, askToNotify, chatId]);
  // ⌘N and ⌘F from a hardware keyboard; Settings on top keeps its own page. Search waits for the drawer to finish
  // opening, whose arrival puts every keyboard away.
  const focusChatSearch = useUIStore((s) => s.focusChatSearch);
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (isOverSettings) return;
        if (command === "newChat") handleNewChat();
        if (command !== "searchChats") return;
        if (useUIStore.getState().chatHistoryOpen) {
          focusChatSearch();
          return;
        }
        openChatHistory();
        setTimeout(focusChatSearch, timingsNamed.drawerOpen);
      }),
    [focusChatSearch, handleNewChat, isOverSettings, openChatHistory],
  );
  return (
    <View className="flex-1 bg-background">
      <Drawer
        progress={drawerProgress}
        isOpen={isDrawerOpen}
        onOpenChange={handleOpenChange}
        panel={
          <ChatHistoryPanel
            isOpen={isDrawerOpen}
            onClose={closeChatHistory}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            {...(chatId !== null ? { currentChatId: chatId } : {})}
          />
        }
      >
        <Slot />
        <FloatingHeader chatId={chatId} onNewChat={handleNewChat} />
      </Drawer>
      {chatId !== null ? (
        <ChatActionsMenu visible={chatMenuOpen} chatId={chatId} onClose={closeChatMenu} onDeleted={handleNewChat} />
      ) : null}
      {/* This belongs to the header, not to the screen: on `/c` the screen does not exist yet, and a sheet mounted
          there would leave the orbs raising a flag nobody renders — then fire it late on the next chat. */}
      <ModelPickerSheet
        visible={modelPickerOpen && !isOverSettings}
        onClose={closeModelPicker}
        chatId={chatId}
      />
      {/* Above the router, so a Reply typed on a banner is sent whichever chat is open, or none. */}
      <NotificationReplies />
    </View>
  );
}
