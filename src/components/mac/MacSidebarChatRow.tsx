// A chat's row: the title, and at its end the dots of a reply being written or the dot of one not read yet.

import React, { useMemo } from "react";
import { View } from "react-native";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import { MacSidebarRow } from "@/components/mac/MacSidebarRow";
import { macSidebar } from "@/lib/design/tokens/components/mac";
import type { MacMenuItem } from "@/lib/mac/types";
import type { ChatSummary } from "@/lib/db/types";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import type { SearchHit } from "@/modules/chat/lib/chatTimestamp";

export type ChatRowCommand = "togglePin" | "rename" | "share" | "delete";

// design: 40-sidebar.mac.html#Mac · Sidebar · row menu
function rowMenu(isPinned: boolean): MacMenuItem[] {
  return [
    { id: "togglePin", title: isPinned ? "Unpin" : "Pin", symbol: isPinned ? "pin.slash" : "pin" },
    { id: "rename", title: "Rename", symbol: "pencil" },
    { id: "share", title: "Share…", symbol: "square.and.arrow.up" },
    { isSection: true, children: [{ id: "delete", title: "Delete Chat", symbol: "trash", isDestructive: true }] },
  ];
}

const ANSWERING = macSidebar.row.answering;
const DOT = { width: macSidebar.row.dot, height: macSidebar.row.dot };

export interface MacSidebarChatRowProps {
  chat: ChatSummary;
  hit: SearchHit | null;
  isSelected: boolean;
  isListFocused: boolean;
  onOpen: (chat: ChatSummary, hit: SearchHit | null) => void;
  onCommand: (chat: ChatSummary, command: ChatRowCommand) => void;
}

// design: 40-sidebar.mac.html#Mac · Sidebar · states
export const MacSidebarChatRow = React.memo(function MacSidebarChatRow({
  chat,
  hit,
  isSelected,
  isListFocused,
  onOpen,
  onCommand,
}: MacSidebarChatRowProps): React.ReactElement {
  const isAnswering = useIsStreaming(chat.id);
  const isUnread = chat.isUnread && !isAnswering;
  const menu = useMemo(() => rowMenu(chat.isPinned), [chat.isPinned]);
  return (
    <MacSidebarRow
      title={chat.title.trim().length > 0 ? chat.title : chat.excerpt}
      snippet={hit?.snippet ?? null}
      isSelected={isSelected}
      isListFocused={isListFocused}
      isStrong={isUnread}
      {...(isAnswering ? { state: "answering" } : isUnread ? { state: "unread" } : {})}
      {...(isAnswering
        ? { trailing: <AnsweringDots dot={ANSWERING.dot} gap={ANSWERING.gap} /> }
        : isUnread
          ? { trailing: <View className="rounded-full bg-primary" style={DOT} /> }
          : {})}
      contextMenu={menu}
      onItemPress={(id): void => onCommand(chat, id as ChatRowCommand)}
      onPress={(): void => onOpen(chat, hit)}
      testID={`sidebar-chat-${chat.id}`}
    />
  );
});
