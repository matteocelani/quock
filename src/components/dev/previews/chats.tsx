// Dev only: every frame of the chats area (design/v2/40-chats.html and the chat states of 70-system.html), rendered from mock data.

import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ChatHistoryView, type ChatHistoryInitial } from "@/components/chat/ChatHistoryView";
import { ChatHome } from "@/components/chat/ChatHome";
import { newChatFailedState } from "@/components/chat/chatStates";
import { usePreviewFlag } from "@/components/dev/usePreviewFlag";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { AppShell } from "@/components/layout/AppShell";
import { StateView } from "@/components/patterns/StateView";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import type { ChatSummary, DbChat, DbMessage, MessageSearchHit } from "@/lib/db/types";
import type { AsyncStatus } from "@/lib/hooks/asyncStatus";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { chatDeletedToast } from "@/lib/hooks/toastCatalog";
import { asChatId, asMessageId, type ChatId } from "@/lib/types/ids";
import { useToastStore } from "@/lib/stores/toast.store";
import { useShellStoreApi } from "@/lib/stores/shell.store";
import { componentLayout } from "@/lib/design/tokens";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { SearchHitTarget } from "@/modules/chat/types";
import type { CloudModel } from "@/modules/models/api/models";

// Today's rows read as a minute old, as the frame dates them.
const MINUTE_MS = SECONDS_PER_MINUTE * MS_PER_SECOND;
const DAY = 24 * 60 * MINUTE_MS;
const NOW = Date.now();

function chat(id: string, title: string, ageDays: number, extra: Partial<ChatSummary> = {}): ChatSummary {
  return {
    id: asChatId(id),
    title,
    excerpt: title,
    updatedAt: NOW - ageDays * DAY - (ageDays === 0 ? MINUTE_MS : 0),
    sizeBytes: 0,
    isPinned: false,
    isUnread: false,
    parentChatId: null,
    ...extra,
  };
}

const OPEN = asChatId("open");
// Pinned (30 + 2 rows), Today (42 + 3 rows) and Yesterday (42 + 2 rows) above, plus the label's extra top air, then the
// frame's own 84pt: "Previous 7 days" lands where the frame scrolled it.
const SCROLLED_LONG_Y = 30 + 88 + 42 + 132 + 42 + 88 + 12 + 84;
const RICE = asChatId("rice");
const ESPRESSO = asChatId("espresso");

interface FrameChatsOptions {
  shouldOmitEspresso?: boolean;
  hasBranch?: boolean;
}

function frameChats(overrides: FrameChatsOptions = {}): ChatSummary[] {
  const list: ChatSummary[] = [
    chat("p1", "Weekly meal plan for two", 9, { isPinned: true }),
    chat("p2", "Trip itinerary: four days in Lis…", 9, { isPinned: true }),
    ...(overrides.hasBranch ? [chat("branch", "Branch – Weekend in Lisbon", 0)] : []),
    chat("open", "A bat and a ball cost $1.10. T…", 0),
    chat("rice", "Best way to cook rice", 0),
    ...(overrides.hasBranch ? [] : [chat("rn", "Explain React Native’s new…", 0, { isUnread: true })]),
    ...(overrides.hasBranch ? [chat("lisbon", "Weekend in Lisbon", 1)] : []),
    ...(overrides.shouldOmitEspresso ? [] : [chat("espresso", "Espresso or Moka?", 1)]),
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

const HOLD_MS = 86_400_000;
const MODEL = "glm-5.3";
const BAT: readonly [string, string] = [
  "A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much is the ball?",
  "The ball costs 5 cents. If the ball were 10 cents, the bat would be $1.10 and the total $1.20, so it has to be less.",
];
const LISBON: readonly [string, string] = [
  "Same trip, but we arrive Saturday at noon. What changes?",
  "Arriving at noon, skip the Belém morning and start in Alfama: lunch near the Sé, then the 28 tram up to Graça for the light at Senhora do Monte.",
];

function message(chatId: ChatId, id: number, role: "user" | "assistant", content: string): DbMessage {
  return {
    id: asMessageId(id),
    chatId,
    role,
    content,
    thinking: null,
    model: role === "user" ? null : MODEL,
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: false,
    hasReadWeb: false,
    versionIndex: 0,
    versionCount: 1,
  };
}

function chatRow(id: ChatId): DbChat {
  return {
    id,
    title: "Preview",
    createdAt: NOW,
    updatedAt: NOW,
    syncedAt: null,
    model: MODEL,
    thinkEnabled: false,
    webSearchEnabled: true,
    parentChatId: null,
    parentMessageId: null,
  };
}

// How the page's chat read comes back: its turns, or still reading, failed, or gone (no such row in the database).
type PageState = { turns: readonly string[] } | "loading" | "error" | "missing";

// Seeds the caches before the first render, so the real screen and header never read the database or the network.
function useSeedPage(chatId: ChatId, state: PageState): void {
  const queryClient = useQueryClient();
  useState(() => {
    queryClient.setQueryData<CloudModel[]>(queryKeys.cloudModels(), [{ name: MODEL, capabilities: ["completion", "tools"] }]);
    queryClient.setQueryData(queryKeys.modelDetails(MODEL), { capabilities: ["completion", "tools"], contextLength: null });
    queryClient.setQueryData(queryKeys.chatModel(chatId), MODEL);
    queryClient.setQueryData(queryKeys.messageExtras(chatId), new Map());
    if (typeof state === "object") {
      const data: UseChatData = {
        chat: chatRow(chatId),
        messages: state.turns.map((content, i) => message(chatId, i + 1, i % 2 === 0 ? "user" : "assistant", content)),
        attachmentsByMessage: new Map(),
      };
      queryClient.setQueryData(queryKeys.chat(chatId), data);
    } else if (state === "loading") {
      // A read in flight that never lands: the screen's own query joins it instead of reading the database.
      void queryClient.prefetchQuery({ queryKey: queryKeys.chat(chatId), queryFn: () => new Promise<UseChatData>(() => undefined) });
    } else if (state === "error") {
      // A read that already failed, kept failed: the screen must not retry it against the database on mount.
      queryClient.setQueryDefaults(queryKeys.chat(chatId), { retryOnMount: false });
      const query = queryClient.getQueryCache().build(queryClient, { queryKey: queryKeys.chat(chatId) });
      query.setState({ ...query.state, status: "error", error: new Error("Preview: the database failed"), errorUpdatedAt: NOW });
    }
    return null;
  });
}

interface PageProps {
  chatId: ChatId;
  state: PageState;
  highlight?: SearchHitTarget;
}

// The open chat as the app draws it: the real screen and the floating header over it.
function Page({ chatId, state, highlight }: PageProps): React.ReactElement {
  useSeedPage(chatId, state);
  return (
    <>
      <ChatHome chatId={chatId} {...(highlight !== undefined ? { highlight } : {})} />
      <ChatHeader chatId={chatId} onNewChat={noop} />
    </>
  );
}

interface DrawerFrameProps {
  status?: AsyncStatus;
  chats?: ChatSummary[];
  hits?: readonly MessageSearchHit[];
  initial?: ChatHistoryInitial;
  currentChatId?: ChatId;
  page?: readonly string[];
  hasToast?: boolean;
}

function DrawerFrame({
  status = "ready",
  chats = frameChats(),
  hits = [],
  initial,
  currentChatId = OPEN,
  page = BAT,
  hasToast = false,
}: DrawerFrameProps): React.ReactElement {
  const controller = useRef<AbortController>(new AbortController());
  const shell = useShellStoreApi();
  // The drawer is open in the app's own state too, which is what lays a toast across it.
  useState(() => {
    shell.getState().openSidebar();
    return null;
  });
  useEffect(() => {
    // The answering dots follow a stream that is running, so the preview starts one for the rice chat.
    const stream = controller.current;
    useStreamingStore.getState().startStream(RICE, stream);
    if (hasToast) {
      useToastStore.getState().show({ ...chatDeletedToast(noop), duration: HOLD_MS });
    }
    return (): void => useStreamingStore.getState().endStream(RICE, stream);
  }, [hasToast]);
  return (
    <AppShell
      isSidebarOpen
      onSidebarOpenChange={noop}
      sidebar={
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
      <Page chatId={currentChatId} state={{ turns: page }} />
    </AppShell>
  );
}

const SEARCH_HITS: MessageSearchHit[] = [
  { chatId: asChatId("h1"), messageId: asMessageId(1), content: "Anchor it, then this regex finds every date in that format." },
  { chatId: asChatId("h2"), messageId: asMessageId(2), content: "In a CSV, one regex strips the spaces from each phone number." },
  { chatId: asChatId("h3"), messageId: asMessageId(3), content: "To rename them, a regex pulls the date out of the filename." },
  { chatId: asChatId("h4"), messageId: asMessageId(4), content: "Then the regex checks the format of the tax code." },
];

// A day of this year (the frame's month-day labels), at noon.
function onDay(month: number, day: number): number {
  return new Date(new Date(NOW).getFullYear(), month, day, 12).getTime();
}

// The latest given weekday at least two days back, so the result row shows its short name.
function lastWeekday(weekday: number): number {
  for (let back = 2; back <= 6; back += 1) {
    const at = NOW - back * DAY;
    if (new Date(at).getDay() === weekday) return at;
  }
  return NOW - 2 * DAY;
}

function searchChats(): ChatSummary[] {
  return [
    ...frameChats(),
    { ...chat("t1", "Regex for Italian phone…", 0), updatedAt: onDay(2, 2) },
    { ...chat("h1", "Parse server logs by date", 0), updatedAt: lastWeekday(1) },
    { ...chat("h2", "Clean up a CSV of phone…", 0), updatedAt: lastWeekday(0) },
    { ...chat("h3", "Python script to rename…", 0), updatedAt: onDay(1, 12) },
    { ...chat("h4", "Validate Italian tax codes", 0), updatedAt: onDay(0, 30) },
  ];
}

const HIT = asChatId("hit");
const HIT_TURNS: readonly string[] = [
  "My server log is a mess. How should I write each line?",
  "Pick one format and keep to it. Mixed formats are what make a log hard to search: some lines start with a time, others with a level, and a few with nothing useful at all.\n\nWrite one event per line, in a fixed order, so each line starts with an ISO date, then the level and the message.",
  "How do I pull out only the lines from March 3?",
  "Anchor a regex at the start of each line. This regex finds every date in that format, and grep keeps only those lines:\n\n```bash\ngrep -E '^2026-03-03' server.log\n```\n\nTo keep a range, swap the date for a pattern like 2026-03-0[3-5].",
  // The talk went on after the hit, so the list has the room to open it where the frame draws it.
  "Thanks, that works.",
  "Glad it helped. The same anchor works for any date format: change the pattern, keep the caret.",
];

// The frame catches the wash before it fades, so the preview holds it up.
function HitOpened(): React.ReactElement {
  usePreviewFlag("shouldHoldSearchHit", true);
  return (
    <View className="flex-1 bg-background">
      <Page chatId={HIT} state={{ turns: HIT_TURNS }} highlight={{ messageId: asMessageId(4), query: "regex" }} />
    </View>
  );
}

// `/c` after creating the chat row failed: app/c/index.tsx draws this notice under the header, with no composer.
function NewChatFailed(): React.ReactElement {
  useSeedPage(asChatId("new"), "loading");
  return (
    <View className="flex-1 bg-background">
      <StateView layout="screen" {...newChatFailedState(noop)} />
      <ChatHeader chatId={null} onNewChat={noop} />
    </View>
  );
}

interface SystemFrameProps {
  state: PageState;
}

// The System frames on the real ChatHome: the chat read stays pending, fails, or finds no row.
function SystemFrame({ state }: SystemFrameProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background">
      <Page chatId={asChatId(`system-${String(state)}`)} state={state} />
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Chats · open": () => <DrawerFrame />,
  "Chats · branch at top": () => (
    <DrawerFrame chats={frameChats({ hasBranch: true })} currentChatId={asChatId("branch")} page={LISBON} />
  ),
  "Chats · scrolled long": () => <DrawerFrame initial={{ scrollY: SCROLLED_LONG_Y }} />,
  "Chats · swipe to delete": () => <DrawerFrame initial={{ swipe: { chatId: ESPRESSO, action: "delete" } }} />,
  "Chats · swipe to pin": () => <DrawerFrame initial={{ swipe: { chatId: ESPRESSO, action: "pin" } }} />,
  "Chats · long-press": () => (
    <DrawerFrame
      initial={{ menu: { chatId: ESPRESSO, frame: { x: 8, y: 496, width: 286, height: componentLayout.drawer.rowMinHeight } } }}
    />
  ),
  "Chats · rename": () => <DrawerFrame initial={{ renamingChatId: ESPRESSO }} />,
  "Chats · deleted with undo": () => <DrawerFrame chats={frameChats({ shouldOmitEspresso: true })} hasToast />,
  "Chats · search results": () => (
    <DrawerFrame chats={searchChats()} hits={SEARCH_HITS} initial={{ query: "regex", isSearchFocused: true }} />
  ),
  "Chats · search no results": () => <DrawerFrame initial={{ query: "passport", isSearchFocused: true }} />,
  "Chats · loading": () => <DrawerFrame status="loading" chats={[]} />,
  "Chats · couldn’t load": () => <DrawerFrame status="error" chats={[]} />,
  "Chats · empty": () => <DrawerFrame chats={[]} currentChatId={asChatId("empty")} page={[]} />,
  "Chats · search hit opened": () => <HitOpened />,
  "System · chat loading": () => <SystemFrame state="loading" />,
  "System · chat failed": () => <SystemFrame state="error" />,
  "System · chat unavailable": () => <SystemFrame state="missing" />,
  "System · new chat failed": () => <NewChatFailed />,
};
