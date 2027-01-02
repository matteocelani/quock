// The chats list as the drawer's panel: wires the stored chats, the message search and the row actions into ChatHistoryView.

import React, { useCallback, useState } from "react";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useListMessageHits } from "@/modules/chat/hooks/useListMessageHits";
import { toAsyncStatus } from "@/lib/hooks/asyncStatus";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";
import { useIsSidebarShown, useShellStore } from "@/lib/stores/shell.store";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { useDeleteEmptyChats } from "@/modules/chat/hooks/useDeleteEmptyChats";
import type { ChatId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";

export interface ChatHistoryPanelProps {
  onClose: () => void;
  onSelectChat: (chatId: ChatId, hit?: SearchHitTarget) => void;
  onNewChat: () => void;
  // Excluded from `deleteEmpty()` so the currently-open empty chat is not removed under the Composer's feet.
  currentChatId?: ChatId;
}

interface EmptyChatsSweepProps {
  keepId: ChatId | undefined;
}

// Apart from the panel, so opening the drawer re-renders this and not every row: the slide starts after that commit.
function EmptyChatsSweep({ keepId }: EmptyChatsSweepProps): null {
  // Keyed on the panel being on screen, not on the drawer flag: a tiled sidebar never opens, yet it must still sweep.
  useDeleteEmptyChats(useIsSidebarShown(), keepId);
  return null;
}

// Memoized: the drawer's owner renders on every open and close, and nothing the panel draws changes with it.
export const ChatHistoryPanel = React.memo(function ChatHistoryPanel({
  onClose,
  onSelectChat,
  onNewChat,
  currentChatId,
}: ChatHistoryPanelProps): React.ReactElement {
  const chatsQuery = useChats();
  const deleteWithUndo = useDeleteChatWithUndo();
  const actions = useChatActions();
  const { user } = useAuth();
  const { openSettings } = useChatCommands(currentChatId ?? null);
  const [query, setQuery] = useState<string>("");
  const messageHits = useListMessageHits(query);
  const { refetch: refetchChats } = chatsQuery;
  const handleSelect = useCallback(
    (id: ChatId, hit?: SearchHitTarget): void => {
      onSelectChat(id, hit);
      onClose();
    },
    [onSelectChat, onClose],
  );
  const handleNew = useCallback((): void => {
    // Delegate creation to the `/c` route so exactly one chat row is created per tap.
    onNewChat();
    onClose();
  }, [onNewChat, onClose]);
  // Around a fold the chats own their half of the window, so only a tiled or overlaid sidebar can be put away.
  const { sidebar } = useDevice();
  const setSidebarHidden = useShellStore((s) => s.setSidebarHidden);
  const canHide = sidebar.mode === "tiled" || sidebar.mode === "overlay";
  const isBeside = isSidebarBeside(sidebar.mode);
  const handleHide = useCallback((): void => {
    if (isBeside) setSidebarHidden(true);
    else onClose();
  }, [isBeside, onClose, setSidebarHidden]);
  const status = toAsyncStatus(chatsQuery, chatsQuery.data !== undefined);
  return (
    <>
      <EmptyChatsSweep keepId={currentChatId} />
      <ChatHistoryView
        status={status}
        chats={chatsQuery.data ?? []}
        messageHits={messageHits.data ?? []}
        userName={user?.name}
        userAvatarUri={user?.avatarurl}
        userPlan={user?.plan}
        {...(currentChatId !== undefined ? { currentChatId } : {})}
        onQueryChange={setQuery}
        onSelectChat={handleSelect}
        onNewChat={handleNew}
        {...(canHide ? { onHideSidebar: handleHide } : {})}
        onPin={actions.setPinned}
        onDelete={deleteWithUndo}
        onRename={actions.rename}
        onShare={actions.share}
        onRetry={(): void => void refetchChats()}
        onOpenSettings={openSettings}
      />
    </>
  );
});
