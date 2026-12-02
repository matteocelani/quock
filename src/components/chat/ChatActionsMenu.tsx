// The header's More menu: Pin and Delete for the open chat, in the design's glass menu under the trailing capsule.

import React, { useCallback } from "react";
import { Pressable as RNPressable, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import Pencil from "lucide-react-native/icons/pencil";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { useDb } from "@/lib/contexts/DbContext";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useRenameChat } from "@/modules/chat/hooks/useRenameChat";
import { useDeleteChat } from "@/modules/chat/hooks/useDeleteChat";
import { useUpdateChatPinned } from "@/modules/chat/hooks/useUpdateChatPinned";
import type { ChatId } from "@/lib/types/ids";

export interface ChatActionsMenuProps {
  visible: boolean;
  chatId: ChatId;
  onClose: () => void;
  // Called after a delete lands, so the route can leave the chat that no longer exists.
  onDeleted: () => void;
}

interface MenuItemProps {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isDanger?: boolean;
}

function MenuItem({ label, icon: Icon, onPress, isDanger = false }: MenuItemProps): React.ReactElement {
  const colors = useThemeColors();
  const tone = isDanger ? colors.destructive : colors.label;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      className="flex-row items-center justify-between px-4"
      style={{ minHeight: componentLayout.chatMenu.itemHeight }}
    >
      <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-label"}>
        {label}
      </Text>
      <Icon size={iconSize.md} color={tone} strokeWidth={strokeWidth.bold} />
    </Pressable>
  );
}

export function ChatActionsMenu({ visible, chatId, onClose, onDeleted }: ChatActionsMenuProps): React.ReactElement | null {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data: chats } = useChats();
  const { messages: messageRepo } = useDb();
  const renameChat = useRenameChat();
  const [isRenaming, setIsRenaming] = React.useState<boolean>(false);
  const [renameValue, setRenameValue] = React.useState<string>("");
  const updatePinned = useUpdateChatPinned();
  const deleteChat = useDeleteChat();
  const [isConfirmingDelete, setIsConfirmingDelete] = React.useState<boolean>(false);
  React.useEffect(() => {
    setIsRenaming(false);
    setIsConfirmingDelete(false);
  }, [chatId]);
  const isPinned = chats?.find((c) => c.id === chatId)?.isPinned === true;
  const handlePin = useCallback((): void => {
    onClose();
    updatePinned.mutate(
      { id: chatId, isPinned: !isPinned },
      {
        onError: (err: Error) => {
          console.warn("ChatActionsMenu: failed to update pin", err);
          toast({ title: isPinned ? "Could not unpin chat" : "Could not pin chat", tone: "error" });
        },
      },
    );
  }, [chatId, isPinned, onClose, toast, updatePinned]);
  // Read when asked, not subscribed: a live chat query would re-render this menu on every streamed token.
  const handleShare = useCallback((): void => {
    onClose();
    messageRepo
      .listByChat(chatId)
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
        console.warn("ChatActionsMenu: share failed", err);
      });
  }, [chatId, messageRepo, onClose, toast]);
  const handleRename = useCallback((): void => {
    onClose();
    setRenameValue(chats?.find((c) => c.id === chatId)?.title ?? "");
    setIsRenaming(true);
  }, [chatId, chats, onClose]);
  const trimmedRename = renameValue.trim();
  const confirmRename = useCallback((): void => {
    if (trimmedRename.length === 0) return;
    setIsRenaming(false);
    renameChat.mutate(
      { id: chatId, title: trimmedRename },
      {
        onSuccess: () => {
          toast({ title: "Chat renamed", tone: "success" });
        },
        onError: (err: Error) => {
          console.warn("ChatActionsMenu: failed to rename", err);
          toast({ title: "Could not rename chat", tone: "error" });
        },
      },
    );
  }, [chatId, renameChat, toast, trimmedRename]);
  const handleDelete = useCallback((): void => {
    onClose();
    setIsConfirmingDelete(true);
  }, [onClose]);
  const confirmDelete = useCallback((): void => {
    setIsConfirmingDelete(false);
    deleteChat.mutate(chatId, {
      onSuccess: () => {
        toast({ title: "Chat deleted", tone: "success" });
        onDeleted();
      },
      onError: (err: Error) => {
        console.warn("ChatActionsMenu: failed to delete", err);
        toast({ title: "Could not delete chat", tone: "error" });
      },
    });
  }, [chatId, deleteChat, onDeleted, toast]);
  return (
    <>
      {visible ? (
        <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} pointerEvents="box-none">
          <RNPressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close menu" />
          <View
            className="absolute overflow-hidden rounded-3xl bg-surface-raised-card"
            style={{
              top: insets.top + componentLayout.floatingHeader.topGap + componentLayout.floatingHeader.orbHeight + componentLayout.chatMenu.gap,
              right: componentLayout.floatingHeader.sidePad,
              width: componentLayout.chatMenu.width,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.separator,
            }}
          >
            <MenuItem label="Share…" icon={ShareIcon} onPress={handleShare} />
            <View className="bg-separator" style={{ height: 0.5 }} />
            <MenuItem label="Rename…" icon={Pencil} onPress={handleRename} />
            <View className="bg-separator" style={{ height: 0.5 }} />
            <MenuItem label={isPinned ? "Unpin" : "Pin"} icon={isPinned ? PinOff : Pin} onPress={handlePin} />
            <View className="bg-separator" style={{ height: 0.5 }} />
            <MenuItem label="Delete Chat" icon={Trash2} onPress={handleDelete} isDanger />
          </View>
        </View>
      ) : null}
      <ConfirmDialog
        visible={isRenaming}
        title="Rename chat"
        confirmLabel="Rename"
        confirmDisabled={trimmedRename.length === 0}
        inputValue={renameValue}
        onChangeInput={setRenameValue}
        inputPlaceholder="Chat title"
        onConfirm={confirmRename}
        onCancel={(): void => {
          setIsRenaming(false);
        }}
      />
      <ConfirmDialog
        visible={isConfirmingDelete}
        title="Delete chat?"
        message="This will permanently remove the conversation from this device."
        destructive
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={(): void => {
          setIsConfirmingDelete(false);
        }}
      />
    </>
  );
}
