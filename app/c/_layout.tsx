// The drawer and the floating orbs live HERE, above the router. Inside a screen they died with it: picking a chat
// replaced the route, so the open drawer unmounted and a closed one took its place — a cut, not a transition.

import { Slot, useGlobalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { AccountSheet } from "@/components/settings/AccountSheet";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { ConversationColumn } from "@/components/layout/ConversationColumn";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { Drawer } from "@/components/ui/Drawer";
import { regularLayout } from "@/lib/design/tokens";
import { useLayout } from "@/lib/hooks/useLayout";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useUIStore } from "@/lib/stores/ui.store";
import { asChatId, type ChatId } from "@/lib/types/ids";
import {
  addOpenedChatListener,
  takeOpenedChatId,
} from "@/lib/notifications/answerNotification";

export default function ChatSectionLayout(): React.ReactElement {
  const router = useRouter();
  const colors = useThemeColors();
  // Regular landscape tiles the chats list beside the page; every other width keeps the slide-over drawer.
  const { isSidebarTiled } = useLayout();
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
  const accountOpen = useUIStore((s) => s.accountOpen);
  const closeModelPicker = useUIStore((s) => s.closeModelPicker);
  const closeAccount = useUIStore((s) => s.closeAccount);
  const chatMenuOpen = useUIStore((s) => s.chatMenuOpen);
  const closeChatMenu = useUIStore((s) => s.closeChatMenu);
  const switchToModelPickerFromAccount = useUIStore(
    (s) => s.switchToModelPickerFromAccount,
  );
  const openChatHistory = useUIStore((s) => s.openChatHistory);
  const closeChatHistory = useUIStore((s) => s.closeChatHistory);
  // A flag left open from a narrow window would otherwise retarget the model picker once the drawer is gone.
  useEffect(() => {
    if (isSidebarTiled) closeChatHistory();
  }, [isSidebarTiled, closeChatHistory]);
  const handleOpenChange = useCallback(
    (shouldOpen: boolean): void => {
      if (shouldOpen) openChatHistory();
      else closeChatHistory();
    },
    [openChatHistory, closeChatHistory],
  );
  // Navigate FIRST, then close: the new chat mounts behind a panel that still covers the screen, so the slide reveals
  // it already loaded instead of revealing the old one and swapping under the user's eyes.
  const handleSelectChat = useCallback(
    (selectedId: ChatId): void => {
      router.replace(`/c/${selectedId}`);
      closeChatHistory();
    },
    [router, closeChatHistory],
  );
  // A tap while Quock is still running. The tap that launches it is taken by `/c` instead, before it makes a new chat.
  // A sheet left open would cover the answer, and the model picker would retarget the tapped chat under the user.
  useEffect(
    () =>
      addOpenedChatListener(() => {
        void takeOpenedChatId().then((openedChatId) => {
          if (openedChatId === null) return;
          closeAccount();
          closeModelPicker();
          closeChatMenu();
          handleSelectChat(openedChatId);
        });
      }),
    [closeAccount, closeModelPicker, closeChatMenu, handleSelectChat],
  );
  const handleNewChat = useCallback((): void => {
    router.replace("/c");
    closeChatHistory();
  }, [router, closeChatHistory]);
  return (
    <View className={isSidebarTiled ? "flex-1 flex-row bg-background" : "flex-1 bg-background"}>
      {/* The page keeps one position in the tree across rotation, so the draft in the composer survives it. */}
      {isSidebarTiled ? (
        <View
          className="bg-surface-raised"
          style={{
            width: regularLayout.sidebarWidth,
            borderRightWidth: StyleSheet.hairlineWidth,
            borderRightColor: colors.separator,
          }}
        >
          <ChatHistoryPanel
            isOpen
            isEmbedded
            onClose={closeChatHistory}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            {...(chatId !== null ? { currentChatId: chatId } : {})}
          />
        </View>
      ) : null}
      <Drawer
        progress={drawerProgress}
        isOpen={isDrawerOpen}
        isDisabled={isSidebarTiled}
        onOpenChange={handleOpenChange}
        panel={
          isSidebarTiled ? null : (
            <ChatHistoryPanel
              isOpen={isDrawerOpen}
              onClose={closeChatHistory}
              onSelectChat={handleSelectChat}
              onNewChat={handleNewChat}
              {...(chatId !== null ? { currentChatId: chatId } : {})}
            />
          )
        }
      >
        <ConversationColumn>
          <Slot />
        </ConversationColumn>
        <FloatingHeader chatId={chatId} onNewChat={handleNewChat} />
      </Drawer>
      {chatId !== null ? (
        <ChatActionsMenu visible={chatMenuOpen} chatId={chatId} onClose={closeChatMenu} onDeleted={handleNewChat} />
      ) : null}
      {/* These two belong to the header, not to the screen: on `/c` the screen does not exist yet, and a sheet mounted
          there would leave the orbs raising a flag nobody renders — then fire it late on the next chat. */}
      <ModelPickerSheet
        visible={modelPickerOpen}
        onClose={closeModelPicker}
        chatId={chatId}
      />
      <AccountSheet
        visible={accountOpen}
        onClose={closeAccount}
        onChangeModel={switchToModelPickerFromAccount}
      />
    </View>
  );
}
