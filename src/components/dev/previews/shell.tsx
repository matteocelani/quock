// Dev only: the chat routes inside AppShell, sidebar and content together, for checking the shell at other sizes
// (`@iPad Pro 13" landscape/shell/Shell · Home`). On iPhone the drawer stays closed, as the app opens.

import React, { useState } from "react";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { previews as conversationPreviews } from "@/components/dev/previews/conversation";
import { previews as homePreviews } from "@/components/dev/previews/home";
import { AppShell } from "@/components/layout/AppShell";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import type { ChatSummary } from "@/lib/db/types";
import { useShellStoreApi } from "@/lib/stores/shell.store";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { MS_PER_DAY } from "@/modules/chat/constants";

const MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
const NOW = Date.now();
const OPEN = asChatId("preview-complete");

function chat(id: string, title: string, ageDays: number, isPinned = false): ChatSummary {
  return {
    id: asChatId(id),
    title,
    excerpt: title,
    updatedAt: NOW - ageDays * MS_PER_DAY - MINUTE,
    sizeBytes: 0,
    isPinned,
    isUnread: false,
    parentChatId: null,
  };
}

const CHATS: ChatSummary[] = [
  chat("p1", "Weekly meal plan for two", 9, true),
  chat("p2", "Trip itinerary: four days in Lisbon", 9, true),
  chat("preview-complete", "A bat and a ball cost $1.10", 0),
  chat("rice", "Best way to cook rice", 0),
  chat("espresso", "Espresso or Moka?", 1),
  chat("regex", "Regex to validate an email address", 1),
  chat("s1", "Summarize this article on sleep", 3),
  chat("s2", "Draft a polite reminder email", 4),
  chat("o1", "Python script to rename photos", 12),
  chat("o2", "Birthday gift ideas for Sam", 13),
];

function noop(): void {}

interface ShellFrameProps {
  content: () => React.ReactElement;
  currentChatId?: ChatId;
  isSidebarHidden?: boolean;
}

function ShellFrame({ content, currentChatId, isSidebarHidden = false }: ShellFrameProps): React.ReactElement {
  const shell = useShellStoreApi();
  useState(() => {
    shell.getState().setSidebarHidden(isSidebarHidden);
    return null;
  });
  return (
    <AppShell
      isSidebarOpen={false}
      onSidebarOpenChange={noop}
      sidebar={
        <ChatHistoryView
          status="ready"
          chats={CHATS}
          messageHits={[]}
          userName="Alex Morgan"
          userAvatarUri={undefined}
          userPlan="free"
          {...(currentChatId !== undefined ? { currentChatId } : {})}
          onQueryChange={noop}
          onSelectChat={noop}
          onNewChat={noop}
          onPin={noop}
          onDelete={noop}
          onRename={noop}
          onShare={noop}
          onRetry={noop}
          onOpenSettings={noop}
        />
      }
    >
      {content()}
    </AppShell>
  );
}

const home = homePreviews["Home · empty"];
const conversation = conversationPreviews["Conversation · complete"];

export const previews: Record<string, () => React.ReactElement> = {
  "Shell · Home": () => <ShellFrame content={home} />,
  "Shell · Conversation": () => <ShellFrame content={conversation} currentChatId={OPEN} />,
  "Shell · sidebar hidden": () => <ShellFrame content={conversation} currentChatId={OPEN} isSidebarHidden />,
};
