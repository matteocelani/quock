// A chat's own menu, built once so the drawer row's long-press and the header's More list the same items in the same
// order: Pin, Rename…, Share…, then Delete Chat apart.

import Pencil from "lucide-react-native/icons/pencil";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import type { MenuSection } from "@/components/patterns/Menu";
import type { ContextMenuItem } from "@/lib/native/NativeContextMenu";
import {
  CHAT_COMMANDS,
  type ChatItemCommandId,
} from "@/modules/chat/hooks/useChatCommands";

export interface ChatItemMenuHandlers {
  onPin: () => void;
  onRename: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export function chatItemMenuSections(isPinned: boolean, handlers: ChatItemMenuHandlers): readonly MenuSection[] {
  return [
    [
      { label: CHAT_COMMANDS[isPinned ? "unpin" : "pin"].label, icon: isPinned ? PinOff : Pin, onPress: handlers.onPin },
      { label: CHAT_COMMANDS.rename.label, icon: Pencil, onPress: handlers.onRename },
      { label: CHAT_COMMANDS.share.label, icon: ShareIcon, onPress: handlers.onShare },
    ],
    [{ label: CHAT_COMMANDS.delete.label, icon: Trash2, onPress: handlers.onDelete, tone: "destructive" }],
  ];
}

// The SF Symbol the system menu draws beside each item.
const ITEM_SYMBOLS: Record<ChatItemCommandId, string> = {
  pin: "pin",
  unpin: "pin.slash",
  rename: "pencil",
  share: "square.and.arrow.up",
  delete: "trash",
};

// The same items for the system menu, keyed by command: a pick there runs through the chat menu's own handlers.
export function chatItemMenuItems(
  isPinned: boolean,
): readonly ContextMenuItem[] {
  const ids: readonly ChatItemCommandId[] = [
    isPinned ? "unpin" : "pin",
    "rename",
    "share",
    "delete",
  ];
  return ids.map((id) => ({
    id,
    title: CHAT_COMMANDS[id].label,
    symbol: ITEM_SYMBOLS[id],
    isDestructive: CHAT_COMMANDS[id].isDestructive === true,
  }));
}
