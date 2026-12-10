// Long-press on a chat row: the page blurs and dims, the row lifts as a preview and the menu opens beneath it — Pin, Rename and Share, then Delete Chat set apart in red.

// design: 40-chats.html#Chats · long-press

import React from "react";
import { View } from "react-native";
import Pencil from "lucide-react-native/icons/pencil";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { Text } from "@/components/ui/Text";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import type { ChatRowFrame } from "@/components/chat/ChatRow";
import { CHAT_COMMANDS } from "@/modules/chat/hooks/useChatCommands";

export interface ChatRowMenuTarget {
  title: string;
  isPinned: boolean;
  frame: ChatRowFrame;
}

export interface ChatRowMenuProps {
  // Null while closed; the last target stays drawn through the fade-out.
  target: ChatRowMenuTarget | null;
  onClose: () => void;
  // Once the menu's window has gone, for an action that opens a window of its own.
  onClosed: () => void;
  onPin: () => void;
  onRename: () => void;
  onShare: () => void;
  onDelete: () => void;
}

const NO_FRAME: ChatRowFrame = { x: 0, y: 0, width: 0, height: 0 };

export function ChatRowMenu({ target, onClose, onClosed, onPin, onRename, onShare, onDelete }: ChatRowMenuProps): React.ReactElement | null {
  const layout = componentLayout.drawer;
  const frame = target?.frame ?? NO_FRAME;
  const liftedHeight = Math.max(frame.height, layout.previewMinHeight);
  const liftedTop = frame.y - (liftedHeight - frame.height) / 2;
  return (
    <MenuLayer
      isOpen={target !== null}
      isModal
      anchor={{ top: liftedTop, bottom: liftedTop + liftedHeight, left: frame.x, width: frame.width }}
      edge={{ left: layout.rowInset }}
      backdrop="dim"
      preview={
        target === null ? undefined : (
          <View
            className="absolute flex-row items-center bg-surface-raised-card"
            style={{
              left: frame.x - layout.rowInset,
              width: frame.width,
              top: liftedTop,
              minHeight: liftedHeight,
              paddingHorizontal: layout.rowPadX,
              borderRadius: layout.rowRadius,
              boxShadow: boxShadow.liftedRow,
            }}
          >
            <Text className="flex-1" numberOfLines={1}>
              {target.title}
            </Text>
          </View>
        )
      }
      sections={[
        [
          { label: CHAT_COMMANDS[target?.isPinned === true ? "unpin" : "pin"].label, icon: target?.isPinned === true ? PinOff : Pin, onPress: onPin },
          { label: CHAT_COMMANDS.rename.label, icon: Pencil, onPress: onRename },
          { label: CHAT_COMMANDS.share.label, icon: ShareIcon, onPress: onShare },
        ],
        [{ label: CHAT_COMMANDS.delete.label, icon: Trash2, onPress: onDelete, tone: "destructive" }],
      ]}
      onClose={onClose}
      onClosed={onClosed}
      testID="chat-row-menu"
    />
  );
}
