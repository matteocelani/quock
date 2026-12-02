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
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { useDb } from "@/lib/contexts/DbContext";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useRenameChat } from "@/modules/chat/hooks/useRenameChat";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useUpdateChatPinned } from "@/modules/chat/hooks/useUpdateChatPinned";
import type { ChatId } from "@/lib/types/ids";

export interface ChatActionsMenuProps {
  visible: boolean;
  chatId: ChatId;
  onClose: () => void;
  // Called after a delete lands, so the route can leave the chat that no longer exists.
  onDeleted: () => void;
}

const M = componentLayout.chatMenu;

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
    <Pressable onPress={onPress} accessibilityLabel={label}>
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: M.itemHeight, paddingHorizontal: M.itemPadX }}
      >
        <Text className={isDanger ? "font-sans text-body text-destructive" : "font-sans text-body text-label"}>
          {label}
        </Text>
        <Icon size={M.iconSize} color={tone} strokeWidth={M.iconStroke} />
      </View>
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
  const deleteChat = useDeleteChatWithUndo();
  React.useEffect(() => {
    setIsRenaming(false);
  }, [chatId]);
  const isPinned = chats?.find((c) => c.id === chatId)?.isPinned === true;
  const handlePin = useCallback((): void => {
    onClose();
    updatePinned.mutate(
      { id: chatId, isPinned: !isPinned },
      {
        onError: (err: Error) => {
          console.warn("ChatActionsMenu: failed to update pin", err);
          toast({
            title: isPinned ? "Couldn't unpin the chat." : "Couldn't pin the chat.",
            description: "Quock couldn't save the change on this iPhone.",
            tone: "error",
            action: {
              label: "Try Again",
              onPress: (): void => updatePinned.mutate({ id: chatId, isPinned: !isPinned }),
            },
          });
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
        onError: (err: Error) => {
          console.warn("ChatActionsMenu: failed to rename", err);
          toast({
            title: "Couldn't rename the chat.",
            description: "Quock couldn't save the change on this iPhone.",
            tone: "error",
            action: {
              label: "Try Again",
              onPress: (): void => renameChat.mutate({ id: chatId, title: trimmedRename }),
            },
          });
        },
      },
    );
  }, [chatId, renameChat, toast, trimmedRename]);
  const handleDelete = useCallback((): void => {
    onClose();
    deleteChat(chatId);
    onDeleted();
  }, [chatId, deleteChat, onClose, onDeleted]);
  return (
    <>
      {visible ? (
        <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} pointerEvents="box-none">
          <RNPressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close menu" />
          <GlassOrb
            variant="regular"
            borderRadius={M.radius}
            style={{
              position: "absolute",
              top: insets.top + componentLayout.floatingHeader.topGap + componentLayout.floatingHeader.orbHeight + M.gap,
              right: componentLayout.floatingHeader.sidePad,
              width: M.width,
            }}
          >
            <MenuItem label="Share…" icon={ShareIcon} onPress={handleShare} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
            <MenuItem label="Rename…" icon={Pencil} onPress={handleRename} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
            <MenuItem label={isPinned ? "Unpin" : "Pin"} icon={isPinned ? PinOff : Pin} onPress={handlePin} />
            {/* Delete sits apart in its own group, as the design draws it. */}
            <View className="bg-fill-tertiary" style={{ height: M.groupGap }} />
            <MenuItem label="Delete Chat" icon={Trash2} onPress={handleDelete} isDanger />
          </GlassOrb>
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
    </>
  );
}
