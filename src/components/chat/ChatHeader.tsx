// The floating header wired to the window's stores: the chats, the model picker and More.

import React, { useCallback } from "react";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useShellStore } from "@/lib/stores/shell.store";
import type { ChatId } from "@/lib/types/ids";

export interface ChatHeaderProps {
  chatId: ChatId | null;
  onNewChat: () => void;
}

export function ChatHeader({ chatId, onNewChat }: ChatHeaderProps): React.ReactElement {
  const isDrawerOpen = useShellStore((s) => s.isSidebarOpen);
  const openSidebar = useShellStore((s) => s.openSidebar);
  const isPickerOpen = useOverlayStore((s) => s.open?.kind === "modelPicker");
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const openChatMenu = useOverlayStore((s) => s.openChatMenu);
  // With the chats open no conversation is in focus, so the pill picks the default model instead (80 spec).
  const handleOpenModelPicker = useCallback(
    (): void => openPicker(isDrawerOpen ? "default" : "current"),
    [isDrawerOpen, openPicker],
  );
  return (
    <FloatingHeader
      chatId={chatId}
      isPickerOpen={isPickerOpen}
      onOpenChats={openSidebar}
      onOpenModelPicker={handleOpenModelPicker}
      onMore={openChatMenu}
      onNewChat={onNewChat}
    />
  );
}
