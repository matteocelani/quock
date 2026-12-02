// Dev only: every frame of the chats area (design/v2/40-chats.html and the chat states of 70-system.html), rendered from mock data.

import React, { useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MessageSquareOff from "lucide-react-native/icons/message-square-off";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import { ChatHistoryView, type ChatHistoryInitial, type ChatHistoryStatus } from "@/components/chat/ChatHistoryView";
import { ChatLoading } from "@/components/chat/ChatLoading";
import { ChatNotice } from "@/components/chat/ChatNotice";
import { MessageList } from "@/components/chat/MessageList";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { Drawer } from "@/components/ui/Drawer";
import type { ChatSummary, DbMessage, MessageSearchHit } from "@/lib/db/types";
import { asChatId, asMessageId, type ChatId } from "@/lib/types/ids";
import { useToastStore } from "@/lib/stores/toast.store";
import { componentLayout } from "@/lib/design/tokens";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function chat(id: string, title: string, ageDays: number, extra: Partial<ChatSummary> = {}): ChatSummary {
  return {
    id: asChatId(id),
    title,
    excerpt: title,
    updatedAt: NOW - ageDays * DAY - (ageDays === 0 ? 60_000 : 0),
    sizeBytes: 0,
    isPinned: false,
    isUnread: false,
    parentChatId: null,
    ...extra,
  };
}

const OPEN = asChatId("open");
const RICE = asChatId("rice");
const RN = asChatId("rn");
const ESPRESSO = asChatId("espresso");

function frameChats(overrides: { withoutEspresso?: boolean; branch?: boolean } = {}): ChatSummary[] {
  const list: ChatSummary[] = [
    chat("p1", "Weekly meal plan for two", 9, { isPinned: true }),
    chat("p2", "Trip itinerary: four days in Lis…", 9, { isPinned: true }),
    ...(overrides.branch ? [chat("branch", "Branch – Weekend in Lisbon", 0)] : []),
    chat("open", "A bat and a ball cost $1.10. T…", 0),
    chat("rice", "Best way to cook rice", 0),
    chat("rn", "Explain React Native’s new…", 0, { isUnread: true }),
    ...(overrides.branch ? [chat("lisbon", "Weekend in Lisbon", 1)] : []),
    ...(overrides.withoutEspresso ? [] : [chat("espresso", "Espresso or Moka?", 1)]),
    chat("regex", "Regex to validate an email ad…", 1),
    chat("s1", "Summarize this article on sle…", 3),
    chat("s2", "Draft a polite reminder email", 3),
    chat("s3", "Plan a 10K training block", 4),
    chat("s4", "Why is the sky blue at noon b…", 5),
    chat("o1", "Python script to rename phot…", 12),
    chat("o2", "Birthday gift ideas for Sam", 13),
    chat("o3", "Learn Italian verbs: essere v…", 14),
    chat("o4", "Budget for the new flat", 15),
    chat("o5", "Fix the SwiftUI layout bug", 16),
    chat("o6", "Sourdough starter schedule", 17),
    chat("o7", "Compare glm-5.2 and deepseek", 18),
    chat("o8", "Cover letter for a UX role", 19),
    chat("o9", "Translate the lease into Engl…", 20),
    chat("o10", "Best hikes near Lake Como", 21),
    chat("o11", "Explain transformers like I’…", 22),
    chat("o12", "Gift note for my grandmother", 23),
    chat("o13", "Pasta for eight on a budget", 24),
    chat("o14", "What is a Roth IRA?", 25),
    chat("o15", "Rewrite my bio for LinkedIn", 26),
  ];
  return list;
}

function noop(): void {}

// The page left visible beside the drawer: the header, a short thread and the composer, drawn plainly.
function PageBehind({ isNewChat = false }: { isNewChat?: boolean }): React.ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-background">
      <View className="absolute left-0 right-0" style={{ top: insets.top + 64, paddingHorizontal: 16, gap: 24 }}>
        {isNewChat ? null : (
          <>
            <View className="self-end bg-fill-secondary" style={{ maxWidth: 300, borderRadius: 22, padding: 14 }}>
              <Text className="font-sans text-body text-foreground">
                A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much is the ball?
              </Text>
            </View>
            <Text className="font-sans text-body text-foreground">
              The ball costs 5 cents. If the ball were 10 cents, the bat would be $1.10 and the total $1.20, so it has to be less.
            </Text>
          </>
        )}
      </View>
      <View
        className="absolute bg-card"
        style={{ left: 12, right: 12, bottom: Math.max(insets.bottom, 12), borderRadius: 28, padding: 18, height: 110 }}
      >
        <Text className="font-sans text-body text-label-tertiary">Ask anything</Text>
      </View>
      <FloatingHeader chatId={null} onNewChat={noop} />
    </View>
  );
}

interface DrawerFrameProps {
  status?: ChatHistoryStatus;
  chats?: ChatSummary[];
  hits?: readonly MessageSearchHit[];
  initial?: ChatHistoryInitial;
  currentChatId?: ChatId;
  isNewChat?: boolean;
  toast?: boolean;
}

function DrawerFrame({
  status = "ready",
  chats = frameChats(),
  hits = [],
  initial,
  currentChatId = OPEN,
  isNewChat = false,
  toast = false,
}: DrawerFrameProps): React.ReactElement {
  const progress = useSharedValue<number>(1);
  const controller = useRef<AbortController>(new AbortController());
  useEffect(() => {
    // The answering dots follow a stream that is running, so the preview starts one for the rice chat.
    useStreamingStore.getState().startStream(RICE, controller.current);
    if (toast) {
      useToastStore.getState().show({ title: "Chat deleted", tone: "success", action: { label: "Undo", onPress: noop } });
    }
    return (): void => useStreamingStore.getState().endStream(RICE);
  }, [toast]);
  return (
    <Drawer
      progress={progress}
      isOpen
      onOpenChange={noop}
      panel={
        <ChatHistoryView
          status={status}
          chats={chats}
          messageHits={hits}
          userName="Alex Morgan"
          userAvatarUri={undefined}
          userPlan="free"
          currentChatId={currentChatId}
          {...(initial !== undefined ? { initial } : {})}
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
      <PageBehind isNewChat={isNewChat} />
    </Drawer>
  );
}

const SEARCH_HITS: MessageSearchHit[] = [
  { chatId: asChatId("h1"), messageId: asMessageId(1), content: "Anchor it, then this regex finds every date in that format." },
  { chatId: asChatId("h2"), messageId: asMessageId(2), content: "In a CSV, one regex strips the spaces from each phone number." },
  { chatId: asChatId("h3"), messageId: asMessageId(3), content: "To rename them, a regex pulls the date out of the filename." },
  { chatId: asChatId("h4"), messageId: asMessageId(4), content: "Then the regex checks the format of the tax code." },
];

function searchChats(): ChatSummary[] {
  return [
    ...frameChats(),
    chat("t1", "Regex for Italian phone…", 15),
    chat("h1", "Parse server logs by date", 2),
    chat("h2", "Clean up a CSV of phone…", 3),
    chat("h3", "Python script to rename…", 20),
    chat("h4", "Validate Italian tax codes", 32),
  ];
}

function message(id: number, role: "user" | "assistant", content: string): DbMessage {
  return {
    id: asMessageId(id),
    chatId: asChatId("hit"),
    role,
    content,
    thinking: null,
    model: "glm-5.3",
    createdAt: NOW,
    updatedAt: NOW,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: false,
    hasReadWeb: false,
    versionIndex: 0,
  } as DbMessage;
}

function HitOpened(): React.ReactElement {
  const insets = useSafeAreaInsets();
  const anchor = useRef<View>(null);
  const messages = [
    message(1, "user", "How do I pull the dates out of my server logs?"),
    message(
      2,
      "assistant",
      "Anchor a regex at the start of each line. This regex finds every date in that format, and grep keeps only those lines:\n\n```bash\ngrep -E '^2026-03-03' server.log\n```\n\nTo keep a range, swap the date for a pattern like 2026-03-0[3-5].",
    ),
  ];
  return (
    <View ref={anchor} className="flex-1 bg-background">
      <MessageList
        anchorSpace={anchor}
        messages={messages}
        isStreaming={false}
        topInset={insets.top + componentLayout.floatingHeader.height}
        highlight={{ messageId: asMessageId(2), query: "regex" }}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
    </View>
  );
}

function Screen({ children }: { children: React.ReactNode }): React.ReactElement {
  return <View className="flex-1 bg-background">{children}</View>;
}

function Composer({ isDisabled = false }: { isDisabled?: boolean }): React.ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <View
      className="absolute bg-card"
      style={{ left: 12, right: 12, bottom: Math.max(insets.bottom, 12), borderRadius: 28, padding: 18, height: 110, opacity: isDisabled ? 0.45 : 1 }}
    >
      <Text className="font-sans text-body text-label-tertiary">Ask anything</Text>
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Chats · open": () => <DrawerFrame />,
  "Chats · branch at top": () => <DrawerFrame chats={frameChats({ branch: true })} currentChatId={asChatId("branch")} />,
  "Chats · scrolled long": () => <DrawerFrame />,
  "Chats · swipe to delete": () => <DrawerFrame initial={{ swipe: { chatId: ESPRESSO, action: "delete" } }} />,
  "Chats · swipe to pin": () => <DrawerFrame initial={{ swipe: { chatId: ESPRESSO, action: "pin" } }} />,
  "Chats · long-press": () => (
    <DrawerFrame
      initial={{ menu: { chatId: ESPRESSO, frame: { x: 8, y: 494, width: 286, height: componentLayout.drawer.rowMinHeight } } }}
    />
  ),
  "Chats · rename": () => <DrawerFrame initial={{ renamingChatId: ESPRESSO }} />,
  "Chats · deleted with undo": () => <DrawerFrame chats={frameChats({ withoutEspresso: true })} toast />,
  "Chats · search results": () => (
    <DrawerFrame chats={searchChats()} hits={SEARCH_HITS} initial={{ query: "regex", isSearchFocused: true }} />
  ),
  "Chats · search no results": () => <DrawerFrame initial={{ query: "passport", isSearchFocused: true }} />,
  "Chats · loading": () => <DrawerFrame status="loading" chats={[]} />,
  "Chats · couldn’t load": () => <DrawerFrame status="error" chats={[]} />,
  "Chats · empty": () => <DrawerFrame chats={[]} isNewChat />,
  "Chats · search hit opened": () => <HitOpened />,
  "System · chat loading": () => (
    <Screen>
      <ChatLoading isImmediate />
      <FloatingHeader chatId={null} onNewChat={noop} />
      <Composer />
    </Screen>
  ),
  "System · chat failed": () => (
    <Screen>
      <ChatNotice
        icon={MessageSquareWarning}
        title="Couldn’t load this chat"
        message="Something went wrong reading it from this iPhone."
        primary={{ label: "Try Again", onPress: noop }}
        secondary={{ label: "New Chat", onPress: noop }}
        bottomInset={componentLayout.chatNotice.composerRoom}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
      <Composer isDisabled />
    </Screen>
  ),
  "System · chat unavailable": () => (
    <Screen>
      <ChatNotice
        icon={MessageSquareOff}
        title="This chat isn’t available"
        message="It may have been deleted, or the link is incomplete."
        primary={{ label: "New Chat", onPress: noop }}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
    </Screen>
  ),
  "System · new chat failed": () => (
    <Screen>
      <ChatNotice
        icon={MessageSquareWarning}
        title="Couldn’t start a new chat"
        message="Something went wrong on this iPhone. Try again in a moment."
        primary={{ label: "Try Again", onPress: noop }}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
    </Screen>
  ),
};
