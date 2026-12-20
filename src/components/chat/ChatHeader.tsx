// The floating header wired to the open chat's model and the window's stores: chats, picker, More and the profile orb.

import React, { useCallback, useMemo } from "react";
import { chatItemMenuItems } from "@/components/chat/chatItemMenu";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { APPLE_INTELLIGENCE_LABEL, isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useIsNewChat } from "@/modules/chat/hooks/useIsNewChat";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useIsSidebarOver, useShellStore } from "@/lib/stores/shell.store";
import type { ChatId } from "@/lib/types/ids";

export interface ChatHeaderProps {
  chatId: ChatId | null;
  onNewChat: () => void;
}

export function ChatHeader({ chatId, onNewChat }: ChatHeaderProps): React.ReactElement {
  const isDrawerOpen = useIsSidebarOver();
  const openSidebar = useShellStore((s) => s.openSidebar);
  const setSidebarHidden = useShellStore((s) => s.setSidebarHidden);
  // On regular width the leading orb is the sidebar toggle: one the person put away comes back beside the page, one
  // that lays over the page slides out, as the iPhone drawer does.
  const isBeside = isSidebarBeside(useDevice().sidebar.mode);
  const handleLeading = useCallback((): void => {
    if (isBeside) setSidebarHidden(false);
    else openSidebar();
  }, [isBeside, openSidebar, setSidebarHidden]);
  const isPickerOpen = useOverlayStore((s) => s.open?.kind === "modelPicker");
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const openChatMenu = useOverlayStore((s) => s.openChatMenu);
  const pickChatMenuItem = useOverlayStore((s) => s.pickChatMenuItem);
  const isPinned =
    useChats().data?.find((c) => c.id === chatId)?.isPinned === true;
  const moreMenu = useMemo(
    () => ({
      items: chatItemMenuItems(isPinned),
      onItemPress: (itemId: string): void => {
        if (chatId !== null) pickChatMenuItem(chatId, itemId);
      },
    }),
    [chatId, isPinned, pickChatMenuItem],
  );
  // With the chats open no conversation is in focus, so the pill picks the default model instead (80 spec).
  const handleOpenModelPicker = useCallback(
    (): void => openPicker(isDrawerOpen ? "default" : "current"),
    [isDrawerOpen, openPicker],
  );
  // The orbs outlive the screen under them: with no chat yet the badge shows the default it will be born with.
  const { model } = useChatModel(chatId);
  const isNewChat = useIsNewChat(chatId);
  const isApple = model !== null && isAppleIntelligenceModel(model.name);
  const hasDraft = useShellStore(
    (s) => chatId !== null && s.draftChatId === chatId,
  );
  const { user } = useAuth();
  const { openSettings } = useChatCommands(chatId);
  const profile = useMemo(
    () => ({
      name: user?.name,
      avatarUri: user?.avatarurl,
      onPress: openSettings,
    }),
    [openSettings, user?.avatarurl, user?.name],
  );
  return (
    <FloatingHeaderView
      modelName={model ? (isApple ? APPLE_INTELLIGENCE_LABEL : formatModelName(model.name)) : null}
      isOnDevice={model?.isOnDevice === true}
      isAppleIntelligence={isApple}
      isNewChat={isNewChat}
      isChatPending={chatId === null}
      isPickerOpen={isPickerOpen}
      hasDraft={hasDraft}
      profile={profile}
      onOpenChats={handleLeading}
      onOpenModelPicker={handleOpenModelPicker}
      onMore={openChatMenu}
      moreMenu={moreMenu}
      onNewChat={onNewChat}
    />
  );
}
