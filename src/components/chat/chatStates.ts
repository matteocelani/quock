// The chat area's states (the chat screen and the chats drawer), so each frame is described once.

import MessageSquareOff from "lucide-react-native/icons/message-square-off";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import SquarePen from "lucide-react-native/icons/square-pen";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import type { StateContent } from "@/components/patterns/StateView";
import { deviceNoun } from "@/lib/device/idiom";

// An empty chat id, or a link to a chat that was deleted or lives on another device: the way forward is a new chat.
// design: 70-system.html#System · chat unavailable
export function chatUnavailableState(onNewChat: () => void): StateContent {
  return {
    icon: MessageSquareOff,
    title: "This chat isn’t available",
    message: "It may have been deleted, or the link is incomplete.",
    actions: [{ label: "New Chat", onPress: onNewChat, testID: "chat-notice-primary" }],
    testID: "chat-unavailable",
  };
}

// A failed read that isn't a deletion (corrupt row, DB error).
// design: 70-system.html#System · chat failed
export function chatFailedState(onRetry: () => void, onNewChat: () => void): StateContent {
  return {
    icon: MessageSquareWarning,
    title: "Couldn’t load this chat",
    message: `Something went wrong reading it from this ${deviceNoun()}.`,
    actions: [
      { label: "Try Again", onPress: onRetry, testID: "chat-notice-primary" },
      { label: "New Chat", onPress: onNewChat, variant: "plain", testID: "chat-notice-secondary" },
    ],
    testID: "chat-failed",
  };
}

// `/c` after creating the chat row failed; it draws no composer.
// design: 70-system.html#System · new chat failed
export function newChatFailedState(onRetry: () => void): StateContent {
  return {
    icon: MessageSquareWarning,
    title: "Couldn’t start a new chat",
    message: `Something went wrong on this ${deviceNoun()}. Try again in a moment.`,
    actions: [{ label: "Try Again", onPress: onRetry, testID: "chat-notice-primary" }],
    testID: "new-chat-failed",
  };
}

// design: 40-chats.html#Chats · couldn’t load
export function chatsFailedState(_error: unknown, retry: () => void): StateContent {
  return {
    icon: TriangleAlert,
    title: "Couldn’t load chats.",
    isTitleLarge: true,
    message: `They’re still on this ${deviceNoun()}.`,
    actions: [{ label: "Try Again", onPress: retry, variant: "secondary", testID: "chats-retry" }],
    testID: "chats-error",
  };
}

// design: 40-chats.html#Chats · empty
export function chatsEmptyState(onNewChat: () => void): StateContent {
  return {
    icon: MessagesSquare,
    message: "Chats you start show up here.",
    actions: [{ label: "New Chat", onPress: onNewChat, icon: SquarePen, testID: "chats-empty-new" }],
    testID: "chats-empty",
  };
}
