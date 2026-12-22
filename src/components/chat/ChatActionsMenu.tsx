// The header's More menu for the open chat: Pin, Rename…, Share…, then Delete Chat apart, under the trailing capsule.
// A new chat shows no More button (FloatingHeader turns it off), so this menu always lists all four items.

// design: 60-overlays.html#Overlays · more menu

import React, { useCallback } from "react";
import { useDevice } from "@/lib/device/DeviceProvider";
import { chatItemMenuSections } from "@/components/chat/chatItemMenu";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { componentLayout } from "@/lib/design/tokens";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useChatRowActions } from "@/modules/chat/hooks/useChatRowActions";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";

export interface ChatActionsMenuProps {
  isOpen: boolean;
  chatId: ChatId;
  onClose: () => void;
  // Called after a delete lands, so the route can leave the chat that no longer exists.
  onDeleted: () => void;
  // An item picked in the header's system menu (iOS), run here so the rename prompt and delete undo stay in one place.
  pickedItemId?: string | null;
}

export function ChatActionsMenu({
  isOpen,
  chatId,
  onClose,
  onDeleted,
  pickedItemId = null,
}: ChatActionsMenuProps): React.ReactElement | null {
  const { insets } = useDevice();
  const { data: chats } = useChats();
  const actions = useChatActions();
  const deleteChat = useDeleteChatWithUndo();
  const resolveChat = useCallback((id: ChatId): ChatSummary | undefined => chats?.find((c) => c.id === id), [chats]);
  const { rename } = useChatRowActions<null>({
    onPin: actions.setPinned,
    onDelete: deleteChat,
    onRename: actions.rename,
    onShare: actions.share,
    resolveChat,
  });
  const cancelRename = rename.cancel;
  React.useEffect(() => {
    cancelRename();
  }, [chatId, cancelRename]);
  const isPinned = chats?.find((c) => c.id === chatId)?.isPinned === true;
  const handlePin = useCallback((): void => {
    onClose();
    actions.setPinned(chatId, !isPinned);
  }, [actions, chatId, isPinned, onClose]);
  const handleShare = useCallback((): void => {
    onClose();
    actions.share(chatId);
  }, [actions, chatId, onClose]);
  const startRename = rename.start;
  const handleRename = useCallback((): void => {
    onClose();
    startRename({ id: chatId, title: chats?.find((c) => c.id === chatId)?.title ?? "" });
  }, [chatId, chats, onClose, startRename]);
  const handleDelete = useCallback((): void => {
    onClose();
    deleteChat(chatId);
    onDeleted();
  }, [chatId, deleteChat, onClose, onDeleted]);
  // Read through a ref: the handlers change with the chats list, and a pick must run once, as it arrives.
  const pickHandlers = React.useRef<Record<string, () => void>>({});
  // Pin and Unpin do what their label said, whatever the pin became since the menu was built.
  React.useLayoutEffect(() => {
    pickHandlers.current = {
      pin: (): void => {
        onClose();
        actions.setPinned(chatId, true);
      },
      unpin: (): void => {
        onClose();
        actions.setPinned(chatId, false);
      },
      rename: handleRename,
      share: handleShare,
      delete: handleDelete,
    };
  });
  // An id with no handler still closes, so no pick is left waiting in the store.
  React.useEffect(() => {
    if (pickedItemId === null) return;
    const run = pickHandlers.current[pickedItemId];
    if (run === undefined) onClose();
    else run();
  }, [pickedItemId, onClose]);
  const header = componentLayout.floatingHeader;
  const capsuleTop = insets.top + header.topGap;
  return (
    <>
      <MenuLayer
        isOpen={isOpen}
        anchor={{ top: capsuleTop, bottom: capsuleTop + header.orbHeight, left: 0, width: 0 }}
        gap={componentLayout.menu.nearGap}
        edge={{ right: header.sidePad }}
        sections={chatItemMenuSections(isPinned, {
          onPin: handlePin,
          onRename: handleRename,
          onShare: handleShare,
          onDelete: handleDelete,
        })}
        onClose={onClose}
        testID="chat-actions-menu"
      />
      <ConfirmDialog
        isOpen={rename.isOpen}
        title="Rename chat"
        confirmLabel="Rename"
        isConfirmDisabled={rename.isConfirmDisabled}
        inputValue={rename.value}
        onChangeInput={rename.setValue}
        inputPlaceholder="Chat title"
        onConfirm={rename.confirm}
        onCancel={rename.cancel}
      />
    </>
  );
}
