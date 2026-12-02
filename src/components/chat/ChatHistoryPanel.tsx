// The chats list as the drawer's panel: wires the stored chats, the message search and the row actions into ChatHistoryView.

import React, { useCallback, useState } from "react";
import { Share } from "react-native";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { useDb } from "@/lib/contexts/DbContext";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useUIStore } from "@/lib/stores/ui.store";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useListMessageHits } from "@/modules/chat/hooks/useListMessageHits";
import { useRenameChat } from "@/modules/chat/hooks/useRenameChat";
import { useUpdateChatPinned } from "@/modules/chat/hooks/useUpdateChatPinned";
import { useToast } from "@/lib/hooks/useToast";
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
  const renameChat = useRenameChat();
  const updateChatPinned = useUpdateChatPinned();
  const toast = useToast();
  const { user } = useAuth();
  const openAccount = useUIStore((s) => s.openAccount);
  const db = useDb();
  const [query, setQuery] = useState<string>("");
  const messageHits = useListMessageHits(query);
  // Sweep empty drafts on each open since /c creates a row on every new-chat tap.
  React.useEffect(() => {
    if (!isOpen) return;
    void db.chats
      .deleteEmpty(currentChatId)
      .then((removed) => {
        if (removed > 0) void chatsQuery.refetch();
      })
      .catch((err: unknown) => {
        console.warn("ChatHistoryPanel: deleteEmpty failed", err);
      });
  }, [isOpen, db.chats, chatsQuery, currentChatId]);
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
  // No toast on success: the row moving to or from Pinned is the confirmation.
  const handlePin = useCallback(
    (id: ChatId, isPinned: boolean): void => {
      updateChatPinned.mutate(
        { id, isPinned },
        {
          onError: (err: Error) => {
            console.warn("ChatHistoryPanel: failed to update pin", err);
            toast({
              title: isPinned ? "Couldn't pin the chat." : "Couldn't unpin the chat.",
              description: "Quock couldn't save the change on this iPhone.",
              tone: "error",
              action: {
                label: "Try Again",
                onPress: (): void => updateChatPinned.mutate({ id, isPinned }),
              },
            });
          },
        },
      );
    },
    [toast, updateChatPinned],
  );
  const handleShare = useCallback(
    (id: ChatId): void => {
      db.messages
        .listByChat(id)
        .then((rows) => {
          const transcript = rows
            .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.length > 0)
            .map((m) => `${m.role === "user" ? "You" : "Quock"}: ${m.content}`)
            .join("\n\n");
          if (transcript.length === 0) {
            toast({ title: "Nothing to share yet", tone: "info" });
            return;
          }
          return Share.share({ message: transcript });
        })
        .catch((err: unknown) => {
          console.warn("ChatHistoryPanel: share failed", err);
        });
    },
    [db.messages, toast],
  );
  // No toast on success either: the new title is already on the row.
  const handleRename = useCallback(
    (id: ChatId, title: string): void => {
      renameChat.mutate(
        { id, title },
        {
          onError: (err: Error) => {
            console.warn("ChatHistoryPanel: failed to rename", err);
            toast({
              title: "Couldn't rename the chat.",
              description: "Quock couldn't save the change on this iPhone.",
              tone: "error",
              action: {
                label: "Try Again",
                onPress: (): void => renameChat.mutate({ id, title }),
              },
            });
          },
        },
      );
    },
    [renameChat, toast],
  );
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
      onPin={handlePin}
      onDelete={deleteWithUndo}
      onRename={handleRename}
      onShare={handleShare}
      onRetry={(): void => void chatsQuery.refetch()}
      onOpenSettings={openAccount}
    />
  );
}
