// The Mac's main window: the system's toolbar and sidebar panel, our list over that panel, and the page beside it. It
// stands above the router, so changing chat replaces the page and nothing else.

import clsx from "clsx";
import { Slot, useGlobalSearchParams, useRouter, useSegments } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { NotificationReplies } from "@/components/chat/NotificationReplies";
import { MacSidebar, type MacSidebarProps } from "@/components/mac/MacSidebar";
import { mainToolbar } from "@/components/mac/mainToolbar";
import { MacDownloadSheet } from "@/components/mac/models/MacDownloadSheet";
import { MacAccountQuestions } from "@/components/mac/onboarding/MacAccountQuestions";
import { historyItems, neighbourChat, rowAfterDelete } from "@/components/mac/sidebarItems";
import { useMacAccount } from "@/components/mac/useMacAccount";
import { useMacMenuBar } from "@/components/mac/useMacMenuBar";
import { useSidebarSlide } from "@/components/mac/useSidebarSlide";
import { Pressable } from "@/components/ui/Pressable";
import { useDevice } from "@/lib/device/DeviceProvider";
import { macShell } from "@/lib/mac/macShell";
import { addOpenedChatListener, takeOpenedChat } from "@/lib/notifications/answerNotification";
import { isMainHeld, useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useShellStore } from "@/lib/stores/shell.store";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { useChatFacts } from "@/modules/chat/hooks/useChatFacts";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useDeleteEmptyChats } from "@/modules/chat/hooks/useDeleteEmptyChats";
import { useStartChatWith } from "@/modules/chat/hooks/useStartChatWith";
import { useSweepLeftoverFiles } from "@/modules/chat/hooks/useSweepLeftoverFiles";
import { groupChats } from "@/modules/chat/lib/chatTimestamp";
import type { CloudModel } from "@/modules/models/api/models";
import { useKeepDefaultModel } from "@/modules/models/hooks/useKeepDefaultModel";
import { useRefreshModelsOnReturn } from "@/modules/models/hooks/useOllamaModels";
import { useOllamaPullToasts } from "@/modules/models/hooks/useOllamaPullToasts";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

export function MacChatSection(): React.ReactElement {
  const router = useRouter();
  const { chatId: rawChatId } = useGlobalSearchParams<{ chatId?: string }>();
  const segments = useSegments() as string[];
  const isUnderFirstRun = segments[0] === "login";
  const chatId = rawChatId === undefined || rawChatId === "" ? null : asChatId(rawChatId);
  // Another account's chats take the place of these, so the open one cannot stay.
  const { accountId } = useAuthContext();
  const shownAccountRef = useRef<string | undefined>(accountId);
  useEffect(() => {
    const previous = shownAccountRef.current;
    shownAccountRef.current = accountId;
    if (previous === undefined || previous === accountId) return;
    // Delete All Data takes the account and the choice at once: the first run is on its way, and must not be replaced.
    const settings = useSettingsStore.getState();
    if (!hasCurrentAiConsent(settings) && !settings.isOnDeviceOnly) return;
    router.replace("/c");
  }, [accountId, router]);
  const { sidebar } = useDevice();
  const { pageStyle, panelStyle, isPanelShown } = useSidebarSlide();
  const { data: chats } = useChats();
  const facts = useChatFacts(chatId);
  const { newChat, selectChat } = useChatCommands(chatId);
  const startChatWith = useStartChatWith();
  const deleteWithUndo = useDeleteChatWithUndo();
  const focusChatSearch = useShellStore((s) => s.focusChatSearch);
  const focusComposer = useMacWindowStore((s) => s.focusComposer);
  const setSidebarFocus = useMacWindowStore((s) => s.setSidebarFocus);
  const showDownloads = useCallback((): void => {
    useMacModelsStore.getState().setSegment("local");
    macShell.openModels();
  }, []);
  // The toast can be read in another window, with this one closed.
  const chatWith = useCallback(
    (model: CloudModel): void => {
      macShell.openMain();
      startChatWith(model);
    },
    [startChatWith],
  );
  useOllamaPullToasts({ onUse: chatWith, onShow: showDownloads });
  useKeepDefaultModel();
  useRefreshModelsOnReturn();
  useSweepLeftoverFiles();
  useDeleteEmptyChats(chatId !== null, chatId ?? undefined);
  // Over a narrow window the list leaves once something is chosen: it covers the page that opens.
  const clearPage = useCallback((): void => {
    if (sidebar.mode === "overlay") macShell.setSidebarVisible(false);
  }, [sidebar.mode]);
  const openChat = useCallback<MacSidebarProps["onOpenChat"]>(
    (id, { hit, isQuiet = false }) => {
      if (!isQuiet) setSidebarFocus(null);
      if (id !== chatId || hit !== undefined) selectChat(id, hit);
      else if (!isQuiet) focusComposer();
      if (!isQuiet) clearPage();
    },
    [chatId, clearPage, focusComposer, selectChat, setSidebarFocus],
  );
  const handleNewChat = useCallback((): void => {
    setSidebarFocus(null);
    clearPage();
    newChat();
  }, [clearPage, newChat, setSidebarFocus]);
  const stepChat = useCallback(
    (step: 1 | -1): void => {
      const next = neighbourChat(groupChats(chats ?? []), chatId, step);
      if (next !== null) openChat(next, {});
    },
    [chatId, chats, openChat],
  );
  const searchChats = useCallback((): void => {
    macShell.setSidebarVisible(true);
    focusChatSearch();
  }, [focusChatSearch]);
  const deleteChat = useCallback(
    (id: ChatId, openNext?: () => void): void => {
      deleteWithUndo(id);
      // Undo brings back a row, not a title being typed.
      useMacWindowStore.getState().setRenaming(null);
      // The open chat goes with its row; the next one in the list takes its place, or a new one.
      if (id !== chatId) return;
      if (openNext !== undefined) {
        openNext();
        return;
      }
      const next = rowAfterDelete(historyItems(groupChats(chats ?? [])), `chat-${id}`);
      if (next === null) handleNewChat();
      else openChat(next.chat.id, { isQuiet: useMacWindowStore.getState().sidebarFocus === "list" });
    },
    [chatId, chats, deleteWithUndo, handleNewChat, openChat],
  );
  const account = useMacAccount();
  useMacMenuBar({ isCovered: isUnderFirstRun, chatId, account, newChat: handleNewChat, stepChat, searchChats, deleteChat });
  // design: 10-window.mac.html#Mac · Home · empty
  const title = chats?.find((chat) => chat.id === chatId)?.title.trim() || "New Chat";
  const hasSheet = useMacWindowStore(isMainHeld);
  // An open picture covers the page, and the toolbar above it would write on the picture.
  const isPhotoOpen = useOverlayStore((s) => s.open?.kind === "photo");
  const toolbar = useMemo(
    () =>
      mainToolbar({
        title,
        canShare: facts.hasUserMessage,
        hasSheet,
        isPhotoOpen,
        account: account.view,
        isSigningIn: account.isSigningIn,
      }),
    [account.isSigningIn, account.view, facts.hasUserMessage, hasSheet, isPhotoOpen, title],
  );
  // A link can lay the first run, which empties the toolbar, over this page: uncovered, it puts its own back.
  useEffect(() => {
    if (!isUnderFirstRun) macShell.setToolbar(toolbar);
  }, [isUnderFirstRun, toolbar]);
  // A click on an answer notification while Quock is running; the one that launches it is taken by `/c`.
  useEffect(
    () =>
      addOpenedChatListener(() => {
        takeOpenedChat()
          .then((opened) => {
            if (opened === null) return;
            macShell.openMain();
            selectChat(opened.chatId, opened.messageId === null ? undefined : { messageId: opened.messageId, query: "" });
          })
          .catch((err: unknown) => console.warn("MacChatSection: the notification's chat did not open", err));
      }),
    [selectChat],
  );
  const isOver = sidebar.mode === "overlay" && !sidebar.isHidden;
  return (
    <View className="flex-1">
      {/* Clear down to the page AppKit draws, which the shadow of its sidebar falls on; AppKit dims it under a panel that
          lies over, so there the page has its own. */}
      <Animated.View
        className={clsx("absolute bottom-0 right-0 top-0", sidebar.mode === "overlay" && "bg-mac-content")}
        style={pageStyle}
      >
        <Slot />
      </Animated.View>
      {isOver ? (
        <Pressable
          className="absolute inset-0"
          scale={1}
          hasHaptic={false}
          onPress={(): void => macShell.setSidebarVisible(false)}
          accessibilityLabel="Hide Sidebar"
        >
          {null}
        </Pressable>
      ) : null}
      {isPanelShown ? (
        // On its way out it answers nobody.
        <Animated.View
          className="absolute inset-0"
          style={panelStyle}
          pointerEvents={sidebar.isHidden ? "none" : "box-none"}
          accessibilityElementsHidden={sidebar.isHidden}
        >
          <MacSidebar
            currentChatId={chatId}
            onOpenChat={openChat}
            onNewChat={handleNewChat}
            onDeleteChat={deleteChat}
          />
        </Animated.View>
      ) : null}
      <NotificationReplies />
      <MacAccountQuestions />
      <MacDownloadSheet />
    </View>
  );
}
