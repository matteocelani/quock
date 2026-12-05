// The header's More menu for the open chat: Share…, Rename…, Pin, then Delete Chat apart, under the trailing capsule.
// An empty new chat has nothing to share, pin or delete, so its menu holds Rename… alone.

// design: 60-overlays.html#Overlays · more menu

import React, { useCallback } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Pencil from "lucide-react-native/icons/pencil";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { componentLayout } from "@/lib/design/tokens";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useIsNewChat } from "@/modules/chat/hooks/useIsNewChat";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import type { ChatId } from "@/lib/types/ids";

export interface ChatActionsMenuProps {
  visible: boolean;
  chatId: ChatId;
  onClose: () => void;
  // Called after a delete lands, so the route can leave the chat that no longer exists.
  onDeleted: () => void;
}

export function ChatActionsMenu({ visible, chatId, onClose, onDeleted }: ChatActionsMenuProps): React.ReactElement | null {
  const insets = useSafeAreaInsets();
  const { data: chats } = useChats();
  const actions = useChatActions();
  const [isRenaming, setIsRenaming] = React.useState<boolean>(false);
  const [renameValue, setRenameValue] = React.useState<string>("");
  const deleteChat = useDeleteChatWithUndo();
  React.useEffect(() => {
    setIsRenaming(false);
  }, [chatId]);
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
  const handleRename = useCallback((): void => {
    onClose();
    setRenameValue(chats?.find((c) => c.id === chatId)?.title ?? "");
    setIsRenaming(true);
  }, [chatId, chats, onClose]);
  const trimmedRename = renameValue.trim();
  const confirmRename = useCallback((): void => {
    if (trimmedRename.length === 0) return;
    setIsRenaming(false);
    actions.rename(chatId, trimmedRename);
  }, [actions, chatId, trimmedRename]);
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
        isOpen={visible}
        anchor={{ top: capsuleTop, bottom: capsuleTop + header.orbHeight, left: 0, width: 0 }}
        gap={componentLayout.menu.nearGap}
        edge={{ right: header.sidePad }}
        sections={
          isEmpty
            ? [[{ label: "Rename…", icon: Pencil, onPress: handleRename }]]
            : [
                [
                  { label: "Share…", icon: ShareIcon, onPress: handleShare },
                  { label: "Rename…", icon: Pencil, onPress: handleRename },
                  { label: isPinned ? "Unpin" : "Pin", icon: isPinned ? PinOff : Pin, onPress: handlePin },
                ],
                [{ label: "Delete Chat", icon: Trash2, onPress: handleDelete, tone: "destructive" }],
              ]
        }
        onClose={onClose}
        testID="chat-actions-menu"
      />
      <ConfirmDialog
        isOpen={isRenaming}
        title="Rename chat"
        confirmLabel="Rename"
        isConfirmDisabled={trimmedRename.length === 0}
        inputValue={renameValue}
        onChangeInput={setRenameValue}
        inputPlaceholder="Chat title"
        onConfirm={confirmRename}
        onCancel={(): void => {
          setIsRenaming(false);
        }}
      />
    </>
  );
}
