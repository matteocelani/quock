// The chats list as the drawer's panel: wires the stored chats, the message search and the row actions into ChatHistoryView.

import React, { useCallback, useState } from "react";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { useRouter } from "expo-router";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useListMessageHits } from "@/modules/chat/hooks/useListMessageHits";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useSweepEmptyChats } from "@/modules/chat/hooks/useSweepEmptyChats";
import type { ChatId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";

export interface ChatHistoryPanelProps {
  // Drives the empty-draft sweep only; the panel itself is always mounted behind the screen.
  isOpen: boolean;
  onClose: () => void;
  onSelectChat: (chatId: ChatId, hit?: SearchHitTarget) => void;
  onNewChat: () => void;
  // Excluded from `deleteEmpty()` so the currently-open empty chat is not removed under the Composer's feet.
  currentChatId?: ChatId;
}

export function ChatHistoryPanel({
  isOpen,
  onClose,
  onSelectChat,
  onNewChat,
  currentChatId,
}: ChatHistoryPanelProps): React.ReactElement {
  const chatsQuery = useChats();
  const deleteWithUndo = useDeleteChatWithUndo();
  const actions = useChatActions();
  const { user } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState<string>("");
  const messageHits = useListMessageHits(query);
  const { refetch: refetchChats } = chatsQuery;
  useSweepEmptyChats(isOpen, currentChatId);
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
  const status = chatsQuery.isLoading
    ? "loading"
    : chatsQuery.isError && chatsQuery.data === undefined
      ? "error"
      : "ready";
  return (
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
      onPin={actions.setPinned}
      onDelete={deleteWithUndo}
      onRename={actions.rename}
      onShare={actions.share}
      onRetry={(): void => void refetchChats()}
      onOpenSettings={(): void => router.push("/settings")}
    />
  );
}
