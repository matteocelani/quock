// Dev only: the reply frames of 20-conversation, on the real ChatHome fed from a seeded cache (no network, no DB writes).

import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AssistantMessage } from "@/components/chat/AssistantMessage";
import { ChatHome } from "@/components/chat/ChatHome";
import { Composer } from "@/components/chat/Composer";
import { usePreviewFlag } from "@/components/dev/usePreviewFlag";
import { SourcesSheet } from "@/components/chat/SourcesSheet";
import { UserMessage } from "@/components/chat/UserMessage";
import { seedChat } from "@/components/dev/previews/chatSeed";
import { SelectionActionsProvider } from "@/components/chat/SelectionActionsContext";
import { ChatHeader } from "@/components/chat/ChatHeader";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type {
  DbChat,
  DbMemoryChange,
  DbMessage,
  DbMessageSource,
  MessageErrorCode,
  MessageRole,
  MessageStatus,
} from "@/lib/db/types";
import { componentLayout } from "@/lib/design/tokens";
import {
  asChatId,
  asMemoryChangeId,
  asMessageId,
  type ChatId,
  type MessageId,
} from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import { COMPLETION_CAPABILITY, THINKING_CAPABILITY } from "@/modules/models/constants";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";

const NOW = 1_800_000_000_000;
// Room under the hand-laid rows so the last one scrolls clear of the composer drawn over them.
const OPEN_THINKING_BOTTOM_PAD = 220;
const noop = (): void => undefined;

interface TurnSpec {
  role: MessageRole;
  content: string;
  status?: MessageStatus;
  errorCode?: MessageErrorCode;
  model?: string;
  thinking?: string;
  thinkingSeconds?: number;
  sentWithWebSearch?: boolean;
  sentWithThink?: boolean;
  versionIndex?: number;
  versionCount?: number;
}

function messageOf(chatId: ChatId, id: number, spec: TurnSpec): DbMessage {
  const isUser = spec.role === "user";
  return {
    id: asMessageId(id),
    chatId,
    role: spec.role,
    content: spec.content,
    thinking: spec.thinking ?? null,
    model: isUser ? null : (spec.model ?? "glm-5.3"),
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: spec.thinking !== undefined ? NOW : null,
    thinkingTimeEnd:
      spec.thinking !== undefined && spec.thinkingSeconds !== undefined
        ? NOW + spec.thinkingSeconds * 1000
        : null,
    status: spec.status ?? "complete",
    errorCode: spec.errorCode ?? null,
    webSearchFailed: false,
    sentWithThink: spec.sentWithThink ?? false,
    sentWithWebSearch: spec.sentWithWebSearch ?? false,
    // The frames draw a search that ran, so the user row carries the mark the app reads for one.
    hasReadWeb: spec.sentWithWebSearch ?? false,
    versionIndex: spec.versionIndex ?? 0,
    versionCount: spec.versionCount ?? 1,
  };
}

function chatOf(id: ChatId, model: string | null): DbChat {
  return {
    id,
    title: "Preview",
    createdAt: NOW,
    updatedAt: NOW,
    syncedAt: null,
    model,
    thinkEnabled: false,
    webSearchEnabled: true,
    parentChatId: null,
    parentMessageId: null,
  };
}

function extrasOf(partial: Partial<MessageExtras>): MessageExtras {
  return {
    sources: [],
    memoryChanges: [],
    errorResetAt: null,
    stepStarts: [],
    ...partial,
  };
}

interface LiveSpec {
  isStreaming?: boolean;
  isReasoning?: boolean;
  tool?: { name: string; query: string };
  preparing?: string;
}

interface ChildrenProps {
  children: React.ReactNode;
}

// Sets a dev-only module flag before the screen's first render; PreviewHost clears it when the next preview mounts.
function OnDevicePhone({ children }: ChildrenProps): React.ReactElement {
  usePreviewFlag("hasOnDeviceSupport", true);
  return <>{children}</>;
}

function ScrolledUp({ children }: ChildrenProps): React.ReactElement {
  usePreviewFlag("shouldOfferJump", true);
  return <>{children}</>;
}

interface SeededProps {
  name: string;
  turns: readonly TurnSpec[];
  model?: string | null;
  extras?: ReadonlyMap<MessageId, MessageExtras>;
  live?: LiveSpec;
  // The composer's Thinking pill, which shows only while it is on.
  isThinkingOn?: boolean;
  isSearchOn?: boolean;
  // What an on-device model can do (a cloud one can search and think).
  capabilities?: readonly string[];
  draft?: string;
  // Lands on the latest turn, as a chat opens, instead of the first one most frames draw.
  isAtEnd?: boolean;
  children?: React.ReactNode;
}

// Seeds the caches and the live stores before the first render so the real screen never reads the database.
function useSeed({ name, turns, model = "glm-5.3", extras, live, isThinkingOn = false, isSearchOn = true, capabilities }: SeededProps): ChatId {
  const queryClient = useQueryClient();
  const chatId = asChatId(`preview-${name}`);
  useState(() => {
    const data: UseChatData = {
      chat: chatOf(chatId, model),
      messages: turns.map((spec, i) => messageOf(chatId, i + 1, spec)),
      attachmentsByMessage: new Map(),
    };
    seedChat(queryClient, {
      chatId,
      data,
      model,
      isThinkingOn,
      isSearchOn,
      ...(extras !== undefined ? { extras } : {}),
      ...(capabilities !== undefined ? { capabilities } : {}),
    });
    return null;
  });
  const liveRef = useRef(live);
  useEffect(() => {
    const spec = liveRef.current;
    const store = useStreamingStore.getState();
    if (spec?.isStreaming === true) store.startStream(chatId, new AbortController());
    if (spec?.isReasoning === true) store.setReasoning(chatId, true);
    if (spec?.tool !== undefined) store.setToolActivity(chatId, spec.tool);
    const preparing = spec?.preparing;
    // The composer warms the model on mount and clears the flag when that settles, so the frame's state is held.
    const unsubscribe =
      preparing === undefined
        ? undefined
        : useOnDevicePreparingStore.subscribe((state) => {
            if (state.model === null) state.setModel(preparing);
          });
    if (preparing !== undefined) useOnDevicePreparingStore.getState().setModel(preparing);
    return (): void => {
      unsubscribe?.();
      useStreamingStore.getState().endStream(chatId);
      useOnDevicePreparingStore.getState().setModel(null);
    };
  }, [chatId]);
  return chatId;
}

function Seeded(props: SeededProps): React.ReactElement {
  const chatId = useSeed(props);
  return (
    <>
      <ChatHome
        chatId={chatId}
        shouldOpenAtStart={props.isAtEnd !== true}
        {...(props.draft !== undefined ? { initialText: props.draft } : {})}
      />
      <ChatHeader chatId={chatId} onNewChat={noop} />
      {props.children}
    </>
  );
}

interface OpenThinkingFrameProps extends SeededProps {
  openStep: number | null;
}

// The reasoning block opens by a tap in the app, so these frames lay the same rows out by hand with it already open.
function OpenThinkingFrame(props: OpenThinkingFrameProps): React.ReactElement {
  const chatId = useSeed(props);
  const insets = useSafeAreaInsets();
  const rows = props.turns.map((spec, i) => messageOf(chatId, i + 1, spec));
  const anchor = useRef<View>(null);
  return (
    <View className="flex-1 bg-background" ref={anchor}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + componentLayout.floatingHeader.orbHeight + componentLayout.thread.topGap,
          paddingBottom: OPEN_THINKING_BOTTOM_PAD,
        }}
      >
        <SelectionActionsProvider value={null}>
          {rows.map((row) =>
            row.role === "user" ? (
              <UserMessage key={row.id} message={row} onEdit={noop} />
            ) : (
              <AssistantMessage
                key={row.id}
                message={row}
                isStreaming={false}
                anchorSpace={anchor}
                onRegenerate={noop}
                onFork={noop}
                extras={props.extras?.get(row.id) ?? extrasOf({})}
                initialThinking={{ isOpen: true, openStep: props.openStep }}
              />
            ),
          )}
        </SelectionActionsProvider>
      </ScrollView>
      <ChatHeader chatId={chatId} onNewChat={noop} />
      <Composer
        chatId={chatId}
        attachments={[]}
        onAttach={noop}
        onEditSend={noop}
        shouldShowDisclaimer={false}
        onRemoveAttachment={noop}
        onClearAttachments={noop}
        onHeightChange={noop}
        isJumpToLatestVisible={false}
        onJumpToLatest={noop}
      />
    </View>
  );
}

const BAT_USER = "A bat and a ball cost $1.10 together. The bat costs $1 more than the ball. How much is the ball?";
const BAT_ANSWER =
  "The ball costs **$0.05**, not $0.10. The *intuitive* answer makes the bat only 90¢ dearer. Call the ball `x`:\n\n- The bat is `x + 1.00`\n- Together, `2x + 1.00 = 1.10`\n- So `2x = 0.10` and **x = $0.05**\n\n```python\n# check the answer\nball = (1.10 - 1.00) / 2\nbat = ball + 1.00\nprint(f\"{ball:.2f} {bat:.2f}\")  # prints 0.05 1.05\n```\n\nSo the bat costs **$1.05**, and together they make $1.10.";
const KYOTO_USER = "When do the cherry blossoms peak in Kyoto?";
const KYOTO_ANSWER =
  "Usually **late March to early April**. This year’s forecast puts full bloom between March 28 and April 6.\n\nShady spots like the Philosopher’s Path and Maruyama Park tend to peak a few days later than the city center, so they’re a good bet if you arrive late.";
const KYOTO_SOURCES: DbMessageSource[] = [
  { title: "Sakura flowering forecast 2027", url: "https://jma.go.jp/sakura" },
  { title: "Kyoto cherry blossom forecast", url: "https://japan-guide.com/kyoto" },
  { title: "Hanami in Kyoto: where and when", url: "https://kyoto.travel/hanami" },
  { title: "Cherry blossom front, week 12", url: "https://weathernews.jp/sakura" },
  { title: "The best hanami spots in Kyoto", url: "https://timeout.com/kyoto" },
];
function sourcesFrame(isSheetOpen: boolean): React.ReactElement {
  const extras = new Map<MessageId, MessageExtras>([
    [asMessageId(2), extrasOf({ sources: KYOTO_SOURCES })],
    [
      asMessageId(4),
      extrasOf({
        sources: [
          { title: "Hanami in Kyoto: where and when", url: "https://kyoto.travel/hanami" },
          { title: "The best hanami spots in Kyoto", url: "https://timeout.com/kyoto" },
        ],
      }),
    ],
  ]);
  const turns: TurnSpec[] = [
    { role: "user", content: KYOTO_USER, sentWithWebSearch: true },
    { role: "assistant", content: KYOTO_ANSWER },
    { role: "user", content: "Which of those is quietest early in the morning?", sentWithWebSearch: true },
    {
      role: "assistant",
      content:
        "**Maruyama Park** before 7am. The Philosopher’s Path fills up by 9, once the tour groups arrive.\n\nGo on a weekday if you can: weekends draw local families from mid-morning.",
    },
  ];
  if (isSheetOpen) {
    return (
      <Seeded name="sources-sheet" turns={turns.slice(0, 2)} extras={extras}>
        <SourcesSheet isOpen sources={KYOTO_SOURCES} onClose={noop} />
      </Seeded>
    );
  }
  return <Seeded name="sources" turns={turns} extras={extras} />;
}

function errorFrame(
  name: string,
  userText: string,
  previous: { user: string; reply: string },
  code: MessageErrorCode,
  extras?: Partial<MessageExtras>,
  model = "glm-5.3",
): React.ReactElement {
  const map =
    extras !== undefined
      ? new Map<MessageId, MessageExtras>([[asMessageId(4), extrasOf(extras)]])
      : undefined;
  // An on-device model has no web search, so its turns carry no "Web search" line.
  const isSearch = !model.endsWith("-mlx");
  return (
    <Seeded
      name={name}
      model={model}
      extras={map}
      turns={[
        { role: "user", content: previous.user, sentWithWebSearch: isSearch },
        { role: "assistant", content: previous.reply, model },
        { role: "user", content: userText, sentWithWebSearch: isSearch },
        { role: "assistant", content: "", status: "error", errorCode: code, model },
      ]}
    />
  );
}

const MEMORY_SAVED: DbMemoryChange = {
  id: asMemoryChangeId(1),
  kind: "saved",
  factId: null,
  content: "Prefers short answers",
  isUndone: false,
};
const MEMORY_FORGOT: DbMemoryChange = {
  id: asMemoryChangeId(2),
  kind: "forgot",
  factId: null,
  content: "Is vegetarian",
  isUndone: false,
};

const MARKDOWN_REPLY =
  "# Kepler's third law\n\nA planet's year depends only on how far it is from the Sun. Square the period and you get the cube of the distance:\n\n$$T^2 = a^3$$\n\nwith $T$ in years and $a$ in astronomical units. The general form brings in the Sun's mass $M$:\n\n$$T^2 = \\frac{4\\pi^2}{GM} \\cdot a^3$$\n\n## Checking it with real planets\n\n| Planet | $a$ (AU) | $T$ (years) | $T^2$ |\n|---|---|---|---|\n| Earth | 1.00 | 1.00 | 1.00 |\n| Mars | 1.52 | 1.88 | 3.53 |\n| Jupiter | 5.20 | 11.86 | 140.7 |\n\n### Try it yourself\n\n1. Look up a planet's distance $a$ in AU\n2. Cube it: 1.52³ ≈ 3.51\n3. Take the square root: √3.51 ≈ **1.88 years**\n\n> Kepler found the pattern in 1618, nearly seventy years before Newton showed why it holds.\n\nThat's why Mars, half again as far out as Earth, takes almost twice as long to go around.";

const PRIME_STEPS =
  "**Ruling out the easy divisors**\n\n**Trying 7, 11 and 13**\n\n7 × 143 = 1,001, so it isn’t prime. Then 143 = 11 × 13, and both of those are prime.\n\n**Looking for a neat example**";

export const previews: Record<string, () => React.ReactElement> = {
  "Conversation · complete": () => (
    <Seeded
      name="complete"
      isThinkingOn
      turns={[
        { role: "user", content: BAT_USER, sentWithWebSearch: true, sentWithThink: true },
        { role: "assistant", content: BAT_ANSWER, thinking: "Let x be the ball.", thinkingSeconds: 8 },
      ]}
    />
  ),
  "Conversation · sources": () => sourcesFrame(false),
  "Conversation · sources sheet": () => sourcesFrame(true),
  "Conversation · memory": () => (
    <Seeded
      name="memory"
      extras={
        new Map<MessageId, MessageExtras>([
          [asMessageId(2), extrasOf({ memoryChanges: [MEMORY_SAVED] })],
          [asMessageId(4), extrasOf({ memoryChanges: [MEMORY_FORGOT] })],
        ])
      }
      turns={[
        { role: "user", content: "Keep your answers short from now on. I read them on the train.", sentWithWebSearch: true },
        { role: "assistant", content: "Got it. Short answers from here on." },
        { role: "user", content: "Also, I’m not vegetarian anymore. I eat fish now.", sentWithWebSearch: true },
        { role: "assistant", content: "Noted. I’ll include fish when you ask for recipes." },
        { role: "user", content: "Dinner idea for tonight?", sentWithWebSearch: true },
        { role: "assistant", content: "**Miso-glazed salmon** with rice and greens. About 20 minutes." },
      ]}
    />
  ),
  "Conversation · thinking expanded": () => (
    <OpenThinkingFrame
      name="thinking-expanded"
      openStep={1}
      isThinkingOn
      extras={
        new Map<MessageId, MessageExtras>([
          [asMessageId(2), extrasOf({ stepStarts: [NOW, NOW + 2000, NOW + 5000] })],
        ])
      }
      turns={[
        { role: "user", content: "Is 1,001 a prime number?", sentWithWebSearch: true, sentWithThink: true },
        {
          role: "assistant",
          thinking: PRIME_STEPS,
          thinkingSeconds: 6,
          content:
            "No. **1,001 = 7 × 11 × 13**, so it has divisors other than 1 and itself.\n\nA fun consequence: any six-digit number made by repeating three digits, like **427,427**, is divisible by 7, 11 and 13, because it equals 427 × 1,001.",
        },
      ]}
    />
  ),
  "Conversation · thinking (unnamed steps)": () => (
    <OpenThinkingFrame
      name="thinking-unnamed"
      model="qwen3.5:4b-mlx"
      capabilities={[COMPLETION_CAPABILITY, THINKING_CAPABILITY]}
      openStep={null}
      isThinkingOn
      turns={[
        { role: "user", content: "Should I bring a jacket to Lisbon in late October?", sentWithThink: true },
        {
          role: "assistant",
          model: "qwen3.5:4b-mlx",
          thinkingSeconds: 7,
          thinking:
            "Late October in Lisbon: days around 21°C, nights closer to 14°C. Warm enough for a T-shirt at lunch.\n\nBut the wind off the river picks up after sunset, and autumn is when the rain comes back, maybe one day in three.\n\nSo not a coat. A light jacket that keeps out wind and a shower, something that packs small.",
          content:
            "Yes, a light one. Days are mild, around **21°C**, but evenings by the river drop to about **14°C** and get breezy, and late October brings the first autumn rain.\n\nA packable rain jacket over a sweater covers everything from a walk in Belém to dinner in Alfama.",
        },
      ]}
    />
  ),
  "Conversation · thinking live": () => (
    <Seeded
      name="thinking-live"
      live={{ isStreaming: true, isReasoning: true }}
      isThinkingOn
      extras={
        new Map<MessageId, MessageExtras>([
          [asMessageId(2), extrasOf({ stepStarts: [NOW, NOW + 2000, NOW + 5000] })],
        ])
      }
      turns={[
        { role: "user", content: "How many weekdays are there between March 3 and April 18, 2027?", sentWithWebSearch: true, sentWithThink: true },
        {
          role: "assistant",
          status: "streaming",
          content: "",
          thinking:
            "**Finding the first weekday**\n\n**Counting whole weeks**\n\n**Checking for holidays**\n\nApril 14 is a Wednesday, so three of those days are weekdays: 30 + 3 = 33.\n\nLet me check whether they want public holidays left out too…",
        },
      ]}
    />
  ),
  "Conversation · pending": () => (
    <Seeded
      name="pending"
      live={{ isStreaming: true }}
      isThinkingOn
      extras={new Map<MessageId, MessageExtras>([[asMessageId(2), extrasOf({ sources: KYOTO_SOURCES })]])}
      turns={[
        { role: "user", content: KYOTO_USER, sentWithWebSearch: true },
        {
          role: "assistant",
          content:
            "Usually **late March to early April**. This year's forecast puts full bloom between March 28 and April 6.\n\nShady spots like the Philosopher's Path and Maruyama Park tend to peak a few days later than the city center, so they're a good bet if you arrive late.",
        },
        { role: "user", content: "Plan a 3-day trip to Kyoto in early April on a moderate budget.", sentWithWebSearch: true, sentWithThink: true },
        { role: "assistant", content: "", status: "pending" },
      ]}
    />
  ),
  "Conversation · streaming": () => (
    <Seeded
      name="streaming"
      live={{ isStreaming: true, tool: { name: "web_search", query: "Philosopher's Path hours" } }}
      isThinkingOn
      turns={[
        { role: "user", content: "Plan a 3-day trip to Kyoto in early April on a moderate budget.", sentWithWebSearch: true, sentWithThink: true },
        {
          role: "assistant",
          status: "streaming",
          thinking: "Plan around the bloom.",
          thinkingSeconds: 14,
          content:
            "Aim for the **first week of April**, when the blossoms peak. Stay near Kyoto Station: every train and most buses start there, and a good business hotel runs about **¥14,000 a night**.\n\n## Day 1 · Higashiyama\n\n- Kiyomizu-dera at 8am, before the tour buses\n- Walk down Sannenzaka to Yasaka Shrine\n- Lunch in Gion, then the gardens of Kennin-ji\n\nIn the afternoon, walk the Philosopher's Path while the cherry trees are at their best",
        },
      ]}
    />
  ),
  "Conversation · opening a page": () => (
    <Seeded
      name="opening"
      live={{ isStreaming: true, tool: { name: "web_fetch", query: "https://en.wikipedia.org/wiki/Yellow_jersey" } }}
      turns={[
        { role: "user", content: "Why is the leader of the Tour de France in yellow?", sentWithWebSearch: true },
        {
          role: "assistant",
          status: "streaming",
          content:
            "Because of the newspaper that started the race. The Tour was created in 1903 by **L’Auto**, a sports daily printed on yellow paper.\n\nThe jersey came later, in 1919, so the crowd could spot the leader",
        },
      ]}
    />
  ),
  "Conversation · loading model": () => (
    <Seeded
      name="loading"
      model="qwen3.5:2b-mlx"
      live={{ isStreaming: true, preparing: "qwen3.5:2b-mlx" }}
      turns={[
        { role: "user", content: "Write a haiku about the first coffee of the morning" },
        { role: "assistant", content: "", status: "pending", model: "qwen3.5:2b-mlx" },
      ]}
    />
  ),
  "Conversation · markdown": () => (
    <ScrolledUp>
      <Seeded name="markdown" isSearchOn={false} turns={[{ role: "assistant", content: MARKDOWN_REPLY }]} />
    </ScrolledUp>
  ),
  "Conversation · interrupted": () => (
    <Seeded
      name="interrupted"
      turns={[
        { role: "user", content: "Give me three words for the smell after rain", sentWithWebSearch: true },
        {
          role: "assistant",
          content:
            "**Petrichor** is the one you're after. Close cousins: *earthy*, *mineral* and *green*.",
        },
        { role: "user", content: "Now describe autumn rain in a few lines", sentWithWebSearch: true },
        {
          role: "assistant",
          status: "interrupted",
          content:
            "Autumn rain arrives slowly, tapping on the windows and turning the streets into mirrors of amber light.\n\nThe air smells of wet leaves and woodsmoke, and the city",
        },
      ]}
    />
  ),
  "Conversation · interrupted (retry)": () => (
    <Seeded
      name="interrupted-retry"
      isThinkingOn
      turns={[
        { role: "user", content: "What’s the fastest way to get from Rome to Florence?", sentWithWebSearch: true },
        {
          role: "assistant",
          content:
            "The **Frecciarossa** high-speed train: about **1h 35m** from Roma Termini to Firenze Santa Maria Novella, with trains every 15 to 30 minutes.",
        },
        { role: "user", content: "And how much does it cost if I book a week ahead?", sentWithWebSearch: true, sentWithThink: true },
        { role: "assistant", status: "interrupted", content: "", thinking: "Fares vary by day.", thinkingSeconds: 3 },
      ]}
    />
  ),
  "Conversation · error": () =>
    errorFrame(
      "error",
      "Summarize this week's AI news",
      {
        user: "What's the difference between RAM and VRAM?",
        reply:
          "**RAM** is your computer's working memory, shared by every app. **VRAM** sits on the graphics card and holds what the GPU works on: textures, frames and, for local AI, the model's weights.\n\nA model that fits in VRAM runs fast. One that spills into RAM still works, just several times slower.",
      },
      "network",
    ),
  "Conversation · error too long": () =>
    errorFrame(
      "error-too-long",
      "Now the same for chapter 14, and a summary of the whole book so far.",
      {
        user: "Here are my notes on chapter 13 of the novel. Same format as before, please.",
        reply:
          "**Chapter 13.** Mara finally reads the letter, and the pace drops just when it should rise. Move the storm to the opening page so the letter lands in the middle of it.\n\nThe dialogue with Teo is the best in the book so far. Keep every line.",
      },
      "tooLong",
    ),
  "Conversation · error declined": () =>
    errorFrame(
      "error-declined",
      "Now write a doctor’s note saying I was sick last Friday.",
      {
        user: "I need a day off on Friday. Help me write to my manager.",
        reply: "Here’s a short, honest note:\n\n> Hi Sam, could I take Friday off? My work for the sprint will be done by Thursday, and Jo can cover any calls.",
      },
      "declined",
    ),
  "Conversation · error rate limit": () =>
    errorFrame(
      "error-rate",
      "Add a day bag and anything for the beach at Cascais",
      {
        user: "Turn these notes into a short packing list for Lisbon",
        reply:
          "**Clothes:** light layers, a sweater for the evenings and a packable rain jacket.\n\n**Shoes:** one pair with real grip. The cobbled hills get slippery when it rains.",
      },
      "rateLimited",
    ),
  "Conversation · usage limit": () => (
    <OnDevicePhone>
      {errorFrame(
      "usage-limit",
      "Which one works better in a flat white?",
      {
        user: "What’s the difference between an espresso and a ristretto?",
        reply:
          "Same coffee, less water. A **ristretto** stops the shot early, at about half the volume of an **espresso**.",
      },
      "subscription",
      { errorResetAt: new Date(2026, 11, 2, 18, 0).getTime() },
      )}
    </OnDevicePhone>
  ),
  "Conversation · unexpected error": () =>
    errorFrame(
      "unexpected",
      "Give me five more, a bit more serious",
      {
        user: "What’s a good name for a grey cat who likes boxes?",
        reply:
          "**Pixel**, **Tofu** or **Parcel**. Parcel is my favorite for a cat who climbs into every box that arrives.",
      },
      "cloud",
      undefined,
      "qwen3.5:2b-mlx",
    ),
  "Conversation · no model": () => (
    <Seeded
      name="no-model"
      model={null}
      draft="And in September?"
      turns={[
        { role: "user", content: "Is it worth visiting the Dolomites in June?", sentWithWebSearch: true },
        {
          role: "assistant",
          model: "glm-5.3",
          content:
            "Yes, especially **late June**. The lifts and huts open around mid-June, the meadows are in flower, and the big summer crowds don’t arrive until July.\n\nSnow can linger on the highest passes, so check before planning a long hike above 2,500 m.",
        },
      ]}
    />
  ),
  "Conversation · complete · AX3": () => (
    <Seeded
      name="ax3"
      isAtEnd
      turns={[
        { role: "user", content: BAT_USER },
        { role: "assistant", content: BAT_ANSWER },
      ]}
    />
  ),
};
