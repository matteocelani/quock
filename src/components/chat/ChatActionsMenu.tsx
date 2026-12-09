// The header's More menu for the open chat: Share…, Rename…, Pin, then Delete Chat apart, under the trailing capsule.
// An empty new chat has nothing to share, pin or delete, so its menu holds Rename… alone.

// design: 60-overlays.html#Overlays · more menu

import React, { useCallback } from "react";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Pencil from "lucide-react-native/icons/pencil";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useDevice } from "@/lib/device/DeviceProvider";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { componentLayout } from "@/lib/design/tokens";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useIsNewChat } from "@/modules/chat/hooks/useIsNewChat";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { CHAT_COMMANDS } from "@/modules/chat/hooks/useChatCommands";
import { useChatRowActions } from "@/modules/chat/hooks/useChatRowActions";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import type { ChatId } from "@/lib/types/ids";

export interface ChatActionsMenuProps {
  isOpen: boolean;
  chatId: ChatId;
  onClose: () => void;
  // Called after a delete lands, so the route can leave the chat that no longer exists.
  onDeleted: () => void;
}

export function ChatActionsMenu({ isOpen, chatId, onClose, onDeleted }: ChatActionsMenuProps): React.ReactElement | null {
  const { insets } = useDevice();
  const { data: chats } = useChats();
  const actions = useChatActions();
  const deleteChat = useDeleteChatWithUndo();
  const { rename } = useChatRowActions<null>({
    onPin: actions.setPinned,
    onDelete: deleteChat,
    onRename: actions.rename,
    onShare: actions.share,
  });
  const cancelRename = rename.cancel;
  React.useEffect(() => {
    cancelRename();
  }, [chatId, cancelRename]);
  const isPinned = chats?.find((c) => c.id === chatId)?.isPinned === true;
  const isEmpty = useIsNewChat(chatId);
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
  const header = componentLayout.floatingHeader;
  const capsuleTop = insets.top + header.topGap;
  return (
    <>
      <MenuLayer
        isOpen={isOpen}
        anchor={{ top: capsuleTop, bottom: capsuleTop + header.orbHeight, left: 0, width: 0 }}
        gap={componentLayout.menu.nearGap}
        edge={{ right: header.sidePad }}
        sections={
          isEmpty
            ? [[{ label: CHAT_COMMANDS.rename.label, icon: Pencil, onPress: handleRename }]]
            : [
                [
                  { label: CHAT_COMMANDS.share.label, icon: ShareIcon, onPress: handleShare },
                  { label: CHAT_COMMANDS.rename.label, icon: Pencil, onPress: handleRename },
                  { label: CHAT_COMMANDS[isPinned ? "unpin" : "pin"].label, icon: isPinned ? PinOff : Pin, onPress: handlePin },
                ],
                [{ label: CHAT_COMMANDS.delete.label, icon: Trash2, onPress: handleDelete, tone: "destructive" }],
              ]
        }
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
