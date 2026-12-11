// A chat's own menu, built once so the drawer row's long-press and the header's More list the same items in the same
// order: Pin, Rename…, Share…, then Delete Chat apart.

import Pencil from "lucide-react-native/icons/pencil";
import Pin from "lucide-react-native/icons/pin";
import PinOff from "lucide-react-native/icons/pin-off";
import ShareIcon from "lucide-react-native/icons/share";
import Trash2 from "lucide-react-native/icons/trash-2";
import type { MenuSection } from "@/components/patterns/Menu";
import { CHAT_COMMANDS } from "@/modules/chat/hooks/useChatCommands";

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
