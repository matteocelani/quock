// Dev only: the Overlays, Toasts and System frames. Chat frames mount the real ChatHome and header on a seeded cache (no
// network, no DB writes). What iOS draws itself (edit menu, context menus, lock screen) is a stand-in drawn here.

import { useQueryClient } from "@tanstack/react-query";
import BatteryFull from "lucide-react-native/icons/battery-full";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Compass from "lucide-react-native/icons/compass";
import Copy from "lucide-react-native/icons/copy";
import Globe from "lucide-react-native/icons/globe";
import LinkIcon from "lucide-react-native/icons/link";
import Link2Off from "lucide-react-native/icons/link-2-off";
import Lock from "lucide-react-native/icons/lock";
import Pencil from "lucide-react-native/icons/pencil";
import Reply from "lucide-react-native/icons/reply";
import ShareIcon from "lucide-react-native/icons/share";
import Signal from "lucide-react-native/icons/signal";
import Wifi from "lucide-react-native/icons/wifi";
import { type LucideIcon } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import QuockSvg from "@/assets/icons/Quock.svg";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { ChatHome } from "@/components/chat/ChatHome";
import { previews as homePreviews } from "@/components/dev/previews/home";
import { previews as onboardingPreviews } from "@/components/dev/previews/onboarding";
import { previews as settingsPreviews } from "@/components/dev/previews/settings";
import { NoticeScreen } from "@/components/global/NoticeScreen";
import { StorageErrorScreen } from "@/components/global/StorageErrorScreen";
import { ToastCapsule } from "@/components/global/ToastContext";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { Drawer } from "@/components/ui/Drawer";
import { GlassOrb } from "@/components/ui/GlassOrb";
import type { ChatSummary, DbAttachment, DbChat, DbMessage, DbMessageSource, MessageRole, MessageStatus } from "@/lib/db/types";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import { notifyAskToast } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useUIStore } from "@/lib/stores/ui.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { asAttachmentId, asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { CloudModel } from "@/modules/models/api/models";

const NOW = 1_800_000_000_000;
const HOLD_MS = 86_400_000;
const MODEL = "glm-5.3";
const noop = (): void => undefined;

interface Turn {
  role: MessageRole;
  content: string;
  sentWithWebSearch?: boolean;
  status?: MessageStatus;
  sources?: readonly string[];
}

const SCRAPER_USER = "Processes or threads for a small web scraper?";
const SCRAPER_ANSWER = [
  "For a scraper, threads are usually the better fit. Most of the time goes to waiting on the network, not the CPU, and threads overlap that waiting cheaply.",
  "Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.",
  "Reach for processes only if parsing gets heavy: they sidestep Python’s GIL, and one crash won’t take the rest down.",
].join("\n\n");
const KYOTO_USER = "When do the cherry blossoms peak in Kyoto?";
const KYOTO_ANSWER =
  "Usually **late March to early April**. The [Japan Meteorological Agency](https://www.jma.go.jp) puts full bloom between March 28 and April 6 this year.\n\nShady spots like the Philosopher’s Path and Maruyama Park tend to peak a few days later than the city center.";
const KYOTO_FAILED_ANSWER =
  "Usually **late March to early April**. This year's forecast puts full bloom between March 28 and April 6.\n\nShady spots like the Philosopher's Path and Maruyama Park peak a few days later than the city center, so they're a good bet if you arrive late.";
const DEEP_DIVE = `Expand on this in depth — detail, reasoning, examples, caveats:\n\n“Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.”`;

const SCRAPER: readonly Turn[] = [
  { role: "user", content: SCRAPER_USER, sentWithWebSearch: true },
  { role: "assistant", content: SCRAPER_ANSWER },
];
const KYOTO: readonly Turn[] = [
  { role: "user", content: KYOTO_USER, sentWithWebSearch: true },
  { role: "assistant", content: KYOTO_ANSWER, sources: ["jma.go.jp", "japan-guide.com", "kyoto.travel", "sakura.weathermap.jp", "kyoto.jp"] },
];
const KYOTO_FAILED: readonly Turn[] = [
  { role: "user", content: KYOTO_USER },
  { role: "assistant", content: KYOTO_FAILED_ANSWER, sources: ["jma.go.jp", "kyoto.travel", "japan-guide.com", "sakura.weathermap.jp"] },
];

// The in-context toast frames pad their thread clear of the toast (top 114, 76 tall); the app itself does not move
// the thread for a toast, so only these previews do.
const TOAST_CLEARANCE = 92;
// At the simulator's AX2 the stacked toast runs to about 400pt, so its frame's thread starts below that.
const AX3_TOAST_CLEARANCE = 326;
// The excerpt frame draws only the last reply and the new turn, low in the thread: the question above is scrolled off.
const EXCERPT_OFFSET = 49;

const CLOUD: CloudModel[] = [{ name: MODEL, description: "Z.ai’s best model for coding", isRecommended: true }];

function chatOf(id: ChatId): DbChat {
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

function messageOf(chatId: ChatId, id: number, turn: Turn): DbMessage {
  const isUser = turn.role === "user";
  return {
    id: asMessageId(id),
    chatId,
    role: turn.role,
    content: turn.content,
    thinking: null,
    model: isUser ? null : MODEL,
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: turn.status ?? "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: turn.sentWithWebSearch ?? false,
    hasReadWeb: (turn.sources?.length ?? 0) > 0,
    versionIndex: 0,
    versionCount: 1,
  };
}

function pdfOf(messageId: number): DbAttachment {
  return {
    id: asAttachmentId(1),
    messageId: asMessageId(messageId),
    filename: "lease-2026.pdf",
    mimeType: "application/pdf",
    data: new Uint8Array(),
    uri: null,
    sizeBytes: 2_516_582,
    textContent: null,
    derivedFrom: null,
  };
}

function extrasOf(turns: readonly Turn[]): Map<MessageId, MessageExtras> {
  const extras = new Map<MessageId, MessageExtras>();
  turns.forEach((turn, i) => {
    if (turn.sources === undefined) return;
    const sources: DbMessageSource[] = turn.sources.map((host) => ({ title: host, url: `https://${host}/` }));
    extras.set(asMessageId(i + 1), { sources, memoryChanges: [], errorResetAt: null, stepStarts: [] });
  });
  return extras;
}

interface ChatFrameProps {
  name: string;
  turns: readonly Turn[];
  withPdf?: boolean;
  // A reply still coming: the composer shows Stop and the pending turn its Thinking line.
  isStreaming?: boolean;
  // Text that came back into the composer after a failed send.
  draft?: string;
  // The thread drawn from its first turn, not scrolled to its latest.
  isAtStart?: boolean;
  // How far below the header the frame starts its thread (it clears a toast, or shows a turn already scrolled off).
  threadOffset?: number;
  children?: React.ReactNode;
}

// The cache is seeded before the first render so the real screen never reads the database.
function ChatFrame({
  name,
  turns,
  withPdf = false,
  isStreaming = false,
  draft,
  isAtStart = false,
  threadOffset = 0,
  children,
}: ChatFrameProps): React.ReactElement {
  const queryClient = useQueryClient();
  const chatId = asChatId(`overlays-${name}`);
  useState(() => {
    const data: UseChatData = {
      chat: chatOf(chatId),
      messages: turns.map((turn, i) => messageOf(chatId, i + 1, turn)),
      attachmentsByMessage: new Map(withPdf ? [[asMessageId(1), [pdfOf(1)]]] : []),
    };
    queryClient.setQueryData(queryKeys.chat(chatId), data);
    queryClient.setQueryData(queryKeys.messageExtras(chatId), extrasOf(turns));
    queryClient.setQueryData(queryKeys.cloudModels(), CLOUD);
    queryClient.setQueryData(queryKeys.chatModel(chatId), MODEL);
    queryClient.setQueryData(queryKeys.modelCapabilities(MODEL), ["completion", "tools"]);
    queryClient.setQueryData(queryKeys.chatComposerModes(chatId), { thinkEnabled: false, webSearchEnabled: true });
    return null;
  });
  const controller = useRef<AbortController>(new AbortController());
  useEffect(() => {
    if (!isStreaming) return undefined;
    useStreamingStore.getState().startStream(chatId, controller.current);
    return (): void => useStreamingStore.getState().endStream(chatId);
  }, [chatId, isStreaming]);
  return (
    <View className="flex-1 bg-background">
      <View className="flex-1" style={{ marginTop: threadOffset }}>
        <ChatHome chatId={chatId} shouldOpenAtStart={isAtStart} {...(draft !== undefined ? { initialText: draft } : {})} />
      </View>
      <FloatingHeader chatId={chatId} onNewChat={noop} />
      {children}
    </View>
  );
}

// Holds a toast on screen for the frame: the store would otherwise dismiss it after its own 3 to 6 seconds.
function HeldToast({ options }: { options: ToastOptions }): null {
  const toast = useToast();
  useEffect(() => {
    toast({ ...options, duration: HOLD_MS });
  }, [toast, options]);
  return null;
}

// Another lane's frame with this frame's toast over it, so the page behind follows that screen as it is fixed.
function WithToast({ base, options }: { base: string; options: ToastOptions }): React.ReactElement {
  const all = { ...homePreviews, ...settingsPreviews, ...onboardingPreviews };
  const render = all[base];
  return (
    <View className="flex-1 bg-background">
      {render !== undefined ? render() : null}
      <HeldToast options={options} />
    </View>
  );
}

const DAY = 86_400_000;
const OPEN_CHAT = asChatId("drawer-kyoto");
const ANSWERING_CHAT = asChatId("drawer-rice");
const DRAWER_CHATS: readonly [string, number, Partial<ChatSummary>?][] = [
  ["Weekly meal plan for two", 9, { isPinned: true }],
  ["Trip itinerary: four days in Lis…", 9, { isPinned: true }],
  ["Cherry blossoms in Kyoto", 0],
  ["Best way to cook rice", 0],
  ["Explain React Native’s new ar…", 0, { isUnread: true }],
  ["Regex to validate an email ad…", 1],
  ["Summarize this article on sle…", 3],
  ["Draft a polite reminder email", 3],
  ["Plan a 10K training block", 4],
  ["Why is the sky blue at noon b…", 5],
  ["Python script to rename phot…", 12],
  ["Birthday gift ideas for Sam", 13],
  ["Learn Italian verbs: essere v…", 14],
  ["Budget for the new flat", 15],
  ["Fix the SwiftUI layout bug", 16],
  ["Sourdough starter schedule", 17],
  ["Compare glm-5.3 and deepseek", 18],
  ["Cover letter for a UX role", 19],
];

function drawerChats(): ChatSummary[] {
  const now = Date.now();
  return DRAWER_CHATS.map(([title, ageDays, extra], i) => ({
    id: i === 2 ? OPEN_CHAT : i === 3 ? ANSWERING_CHAT : asChatId(`drawer-${i}`),
    title,
    excerpt: title,
    updatedAt: now - ageDays * DAY - (i + 1) * 60_000,
    sizeBytes: 0,
    isPinned: false,
    isUnread: false,
    parentChatId: null,
    ...extra,
  }));
}

// Delete Chat from the drawer: the open drawer over Home, and the Undo toast spanning the drawer (the UI store says it
// is open, which is what the viewport reads).
function DrawerToastFrame(): React.ReactElement {
  const progress = useSharedValue<number>(1);
  const controller = useRef<AbortController>(new AbortController());
  useState(() => {
    useUIStore.setState({ chatHistoryOpen: true });
    return null;
  });
  useEffect(() => {
    useStreamingStore.getState().startStream(ANSWERING_CHAT, controller.current);
    return (): void => {
      useStreamingStore.getState().endStream(ANSWERING_CHAT);
      useUIStore.setState({ chatHistoryOpen: false });
    };
  }, []);
  const home = homePreviews["Home · empty"];
  return (
    <>
      <Drawer
        progress={progress}
        isOpen
        onOpenChange={noop}
        panel={
          <ChatHistoryView
            status="ready"
            chats={drawerChats()}
            messageHits={[]}
            userName="Alex Morgan"
            userAvatarUri={undefined}
            userPlan="free"
            currentChatId={OPEN_CHAT}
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
        {home !== undefined ? home() : <View className="flex-1 bg-background" />}
      </Drawer>
      <HeldToast options={TOAST_UNDO} />
    </>
  );
}

const TOAST_INFO: ToastOptions = {
  title: "Model downloaded",
  description: "qwen3.5:2b · 1.6 GB · runs offline",
  tone: "success",
  action: { label: "Use", onPress: noop },
};
const TOAST_WARNING: ToastOptions = {
  title: "Only 2 more files fit",
  description: "A message carries up to 8 attachments.",
  tone: "warning",
};
const TOAST_ERROR: ToastOptions = {
  title: "Couldn’t send",
  description: "Check your connection.",
  tone: "error",
  action: { label: "Try Again", onPress: noop },
};
const TOAST_SEND_FAILED: ToastOptions = {
  title: "Couldn't send.",
  description: "Check your connection. Your text is back in the composer.",
  tone: "error",
  action: { label: "Try Again", onPress: noop },
};
const TOAST_UNDO: ToastOptions = {
  title: "Chat deleted",
  tone: "success",
  action: { label: "Undo", onPress: noop },
};
const TOAST_SESSION: ToastOptions = {
  title: "Session expired",
  description: "Sign in again to use cloud models.",
  tone: "warning",
};
const TOAST_TRIMMED: ToastOptions = {
  title: "Document trimmed",
  description: "Too much text to send in full; the newest parts were kept.",
  tone: "warning",
};
// The 70-system frames word these two as they stood then; the catalog's newer copy is what the app sends.
const TOAST_CAMERA: ToastOptions = {
  title: "Camera access is off",
  description: "Allow it in iOS Settings to take photos.",
  tone: "info",
  action: { label: "Open Settings", onPress: noop },
};
const TOAST_NOTIFY_OFF: ToastOptions = {
  title: "Notifications are off for Quock",
  description: "Turn them on in iOS Settings.",
  tone: "info",
  action: { label: "Open Settings", onPress: noop },
};
const TOAST_ASK = notifyAskToast("Cherry blossoms in Kyoto", noop);

interface CatalogEntry {
  tone: ToastOptions["tone"];
  title: string;
  description?: string;
  action?: string;
}
const E = "error" as const;
const W = "warning" as const;
const I = "info" as const;
const S = "success" as const;
const CATALOG: Record<string, readonly CatalogEntry[]> = {
  Auth: [
    { tone: W, title: "Session expired", description: "Sign in again to use cloud models." },
    { tone: E, title: "Couldn't sign out.", description: "Check your connection, then try again.", action: "Try Again" },
  ],
  Chat: [
    { tone: E, title: "Couldn't send.", description: "Check your connection. Your text is back in the composer.", action: "Try Again" },
    { tone: E, title: "Couldn't retry this reply.", description: "Check your connection, then try again.", action: "Try Again" },
    { tone: E, title: "Couldn't continue this reply.", description: "Check your connection, then try again.", action: "Try Again" },
    { tone: E, title: "Couldn't send your edit.", description: "Check your connection. Your edit is back in the composer.", action: "Try Again" },
    { tone: E, title: "Couldn't create the branch.", description: "This iPhone may be low on storage.", action: "Try Again" },
    { tone: E, title: "Couldn't copy the reply.", description: "The clipboard isn't available right now.", action: "Try Again" },
    { tone: S, title: "Branch ready", description: "Branch – Cherry blossoms in Kyoto", action: "Open Original" },
    { tone: I, title: "Branch ready", description: "It's at the top of your chats.", action: "Open" },
  ],
  "Attachments and PDFs": [
    { tone: I, title: "You can attach up to 8 images", description: "Remove one to add another." },
    { tone: I, title: "You can attach up to 8 files", description: "Remove one to add another." },
    { tone: W, title: "Only 2 of 5 files attached", description: "A message carries up to 8 attachments." },
    { tone: W, title: "Couldn't read lease-2026.pdf.", description: "It's password protected. Your message was sent without it." },
    { tone: W, title: "Couldn't read invoice.pdf.", description: "It's damaged, or not really a PDF. Your message was sent without it." },
    { tone: W, title: "Couldn't save notes.txt.", description: "Your message was sent without it." },
    { tone: W, title: "3 attachments weren't sent", description: "lease-2026.pdf, scan-04.pdf and 1 more couldn't be read." },
    { tone: W, title: "Couldn't read any text in scan-04.pdf.", description: "Choose a model that sees images, then attach it again." },
    { tone: W, title: "Couldn't keep the text read from scan-04.pdf.", description: "Attach it again to read it once more." },
    { tone: W, title: "Some pages were left out", description: "Only the first 30 pages of a scan are read." },
    { tone: W, title: "Some pages were left out", description: "Some pages were too large to send." },
    { tone: W, title: "Some pages were left out", description: "Some pages couldn't be prepared." },
    { tone: W, title: "Document trimmed", description: "Too much text to send in full; the newest parts were kept." },
    { tone: I, title: "Camera access is off", description: "Allow it in Settings to take photos.", action: "Open Settings" },
  ],
  "Chats drawer": [
    { tone: S, title: "Chat deleted", action: "Undo" },
    { tone: E, title: "Couldn't delete the chat.", description: "Quock couldn't save the change on this iPhone.", action: "Try Again" },
    { tone: E, title: "Couldn't rename the chat.", description: "Quock couldn't save the change on this iPhone.", action: "Try Again" },
    { tone: E, title: "Couldn't pin the chat.", description: "Quock couldn't save the change on this iPhone.", action: "Try Again" },
    { tone: E, title: "Couldn't unpin the chat.", description: "Quock couldn't save the change on this iPhone.", action: "Try Again" },
  ],
  Settings: [
    { tone: E, title: "Couldn't delete your chats.", description: "Quock couldn't save the change on this iPhone.", action: "Try Again" },
    { tone: E, title: "Couldn't delete all data.", description: "Check your connection, then try again.", action: "Try Again" },
    { tone: E, title: "Couldn't open the link.", description: "Copy it and open it in Safari.", action: "Copy Link" },
    { tone: I, title: "No Mail account on this iPhone", description: "Write to hello@ollama.com.", action: "Copy Address" },
  ],
  Models: [
    { tone: S, title: "qwen3.5:2b is ready", description: "1.6 GB · works offline", action: "Use" },
    { tone: E, title: "Couldn't remove qwen3.5:2b.", description: "It's still loading. Try again in a moment.", action: "Try Again" },
  ],
  Notifications: [
    { tone: I, title: "Notifications are off for Quock", description: "Allow them in Settings to hear when a reply finishes.", action: "Open Settings" },
    { tone: E, title: "Couldn't turn on notifications.", description: "Try again in a moment.", action: "Try Again" },
  ],
};

function Catalog(): React.ReactElement {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ padding: 16, paddingTop: 64, gap: 10 }}>
      {Object.entries(CATALOG).map(([area, entries]) => (
        <View key={area} style={{ gap: 10 }}>
          <Text className="font-sans text-footnote font-semibold uppercase text-label-secondary">{`${area} · ${entries.length}`}</Text>
          {entries.map((entry, index) => (
            <ToastCapsule
              key={`${entry.title}-${index}`}
              tone={entry.tone ?? "info"}
              title={entry.title}
              {...(entry.description !== undefined ? { description: entry.description } : {})}
              {...(entry.action !== undefined ? { actionLabel: entry.action } : {})}
            />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

// Stand-ins for what iOS draws. Values are the frames' own (60-overlays.html, 70-system.html).
const MENU_WIDTH = 250;
const MENU_RADIUS = 22;
const LIFT_SHADOW = "0 10px 30px rgba(0, 0, 0, 0.18)";
// Over the header and composer, as the system draws it.
const STAND_IN_LAYER = { ...StyleSheet.absoluteFillObject, zIndex: 60 };

function Scrim(): React.ReactElement {
  const colors = useThemeColors();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSheet }]} />;
}

interface StandInMenuItem {
  label: string;
  icon: LucideIcon;
}

// The system context menu: glass, 250 wide, 44pt rows, the symbol trailing.
function StandInMenu({ items, top, side }: { items: readonly StandInMenuItem[]; top: number; side: "left" | "right" }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <GlassOrb variant="regular" borderRadius={MENU_RADIUS} style={{ position: "absolute", top, [side]: 16, width: MENU_WIDTH }}>
      {items.map(({ label, icon: Icon }, i) => (
        <View
          key={label}
          className="flex-row items-center justify-between"
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          }}
        >
          <Text className="font-sans text-body text-foreground">{label}</Text>
          <Icon size={19} color={colors.label} strokeWidth={1.9} />
        </View>
      ))}
    </GlassOrb>
  );
}

const SELECTION_PAGES = {
  first: ["Copy", "Select All", "Look Up", "Translate"],
  more: ["Share…", "Deep Dive", "Search the Web"],
} as const;

// Where "GIL" lands in the reply on this simulator (SF Pro wraps the paragraph as iOS does); measured, not computed.
// The frame keeps 53pt from the menu's top to the selected line's top.
const EDIT_MENU_LIFT = 53;
const GIL_BOX = { left: 145.5, top: 429, width: 24, height: 24 };

// The selection on "GIL" with its handles, and the edit menu above it.
function SelectionStandIn({ page }: { page: keyof typeof SELECTION_PAGES }): React.ReactElement {
  const colors = useThemeColors();
  const isMore = page === "more";
  const divider = <View style={{ width: StyleSheet.hairlineWidth, height: 20, backgroundColor: colors.separator }} />;
  return (
    <View pointerEvents="none" style={STAND_IN_LAYER}>
      <View style={{ position: "absolute", ...GIL_BOX }}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary, opacity: 0.2 }]} />
        <View className="items-center" style={{ position: "absolute", top: -9, left: -4, width: 9 }}>
          <View style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: colors.primary }} />
          <View style={{ width: 2, height: 26, backgroundColor: colors.primary }} />
        </View>
        <View className="items-center" style={{ position: "absolute", top: -1, right: -5, width: 9 }}>
          <View style={{ width: 2, height: 26, backgroundColor: colors.primary }} />
          <View style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: colors.primary }} />
        </View>
      </View>
      <View className="items-center" style={{ position: "absolute", top: GIL_BOX.top - EDIT_MENU_LIFT, left: 0, right: 0 }}>
        <GlassOrb variant="regular" borderRadius={999}>
          <View className="flex-row items-center" style={{ height: 46, paddingHorizontal: 4 }}>
            {isMore ? (
              <>
                <View className="items-center justify-center" style={{ width: 38, height: 44 }}>
                  <ChevronLeft size={17} color={colors.label} strokeWidth={2.2} />
                </View>
                {divider}
              </>
            ) : null}
            {SELECTION_PAGES[page].map((label, i) => (
              <React.Fragment key={label}>
                {i > 0 ? divider : null}
                <View className="justify-center" style={{ height: 44, paddingHorizontal: 12 }}>
                  <Text className="font-sans text-subhead font-medium text-foreground">{label}</Text>
                </View>
              </React.Fragment>
            ))}
            {isMore ? null : (
              <>
                {divider}
                <View className="items-center justify-center" style={{ width: 38, height: 44 }}>
                  <ChevronRight size={17} color={colors.label} strokeWidth={2.2} />
                </View>
              </>
            )}
          </View>
        </GlassOrb>
      </View>
    </View>
  );
}

// Long-press on a sent message: dim, the bubble lifted in place, the menu under it.
function MessageMenuStandIn(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View pointerEvents="none" style={STAND_IN_LAYER}>
      <Scrim />
      <View className="items-end" style={{ position: "absolute", top: 118, left: 16, right: 16 }}>
        <View style={{ borderRadius: 22, backgroundColor: colors.background, boxShadow: LIFT_SHADOW }}>
          <View className="bg-fill-secondary" style={{ maxWidth: 300, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11 }}>
            <Text className="font-sans text-body text-label">{SCRAPER_USER}</Text>
          </View>
        </View>
      </View>
      <StandInMenu
        top={192}
        side="right"
        items={[
          { label: "Copy", icon: Copy },
          { label: "Edit", icon: Pencil },
          { label: "Share…", icon: ShareIcon },
        ]}
      />
    </View>
  );
}

// Long-press on a link: the page preview and the link menu.
function LinkMenuStandIn(): React.ReactElement {
  const colors = useThemeColors();
  const bar = (width: number, height: number): React.ReactElement => (
    <View style={{ width, height, borderRadius: 4, backgroundColor: colors.fillSecondary }} />
  );
  return (
    <View pointerEvents="none" style={STAND_IN_LAYER}>
      <Scrim />
      <View
        className="bg-card"
        style={{ position: "absolute", top: 170, left: 16, right: 16, height: 196, borderRadius: 22, boxShadow: LIFT_SHADOW }}
      >
        <View style={{ flex: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: "hidden" }}>
          <View className="bg-fill-tertiary" style={{ flex: 1, padding: 18, gap: 10 }}>
            {bar(140, 12)}
            {bar(300, 8)}
            {bar(260, 8)}
            {bar(280, 8)}
          </View>
        </View>
        <View className="flex-row items-center" style={{ height: 52, paddingHorizontal: 16, gap: 10 }}>
          <Globe size={17} color={colors.labelSecondary} strokeWidth={1.9} />
          <View className="flex-1">
            <Text className="font-sans text-subhead font-semibold text-foreground">Sakura flowering forecast 2027</Text>
            <Text className="font-sans text-caption-1 text-label-secondary">jma.go.jp</Text>
          </View>
        </View>
      </View>
      <StandInMenu
        top={378}
        side="left"
        items={[
          { label: "Open", icon: Compass },
          { label: "Copy Link", icon: LinkIcon },
          { label: "Share…", icon: ShareIcon },
        ]}
      />
    </View>
  );
}

const NOTIFICATION_RING = "0 0 0 0.5px #e6e6e6, 0 8px 24px rgba(0, 0, 0, 0.1)";

interface BannerProps {
  title: string;
  when: string;
  body: string;
  top: number;
  inset?: number;
  opacity?: number;
}

function Banner({ title, when, body, top, inset = 10, opacity = 1 }: BannerProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <GlassOrb
      variant="regular"
      borderRadius={24}
      style={{ position: "absolute", top, left: inset, right: inset, opacity, boxShadow: NOTIFICATION_RING }}
    >
      <View className="flex-row items-start" style={{ paddingTop: 12, paddingRight: 16, paddingBottom: 12, paddingLeft: 12, gap: 12 }}>
        <View
          className="items-center justify-center bg-card"
          style={{ width: 38, height: 38, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, boxShadow: "0 2px 6px rgba(0, 0, 0, 0.08)" }}
        >
          <QuockSvg width={24} height={24} color={colors.foreground} />
        </View>
        <View className="flex-1" style={{ gap: 1 }}>
          <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
            <Text className="flex-1 font-sans text-subhead font-semibold text-foreground">{title}</Text>
            <Text className="font-sans text-footnote text-label-secondary">{when}</Text>
          </View>
          <Text className="font-sans text-subhead text-foreground">{body}</Text>
        </View>
      </View>
    </GlassOrb>
  );
}

// The older notifications of the same chat, peeking under the newest one.
function StackPlate({ top, inset, opacity }: { top: number; inset: number; opacity: number }): React.ReactElement {
  return (
    <GlassOrb
      variant="regular"
      borderRadius={24}
      style={{ position: "absolute", top, left: inset, right: inset, opacity, boxShadow: NOTIFICATION_RING }}
    >
      <View style={{ height: 76 }} />
    </GlassOrb>
  );
}

const KYOTO_LINE = "Peak bloom usually lands in the first week of April, a few days later than in Tokyo.";
const KYOTO_MORE = `${KYOTO_LINE} For 2027 the forecasts point to April 2–6, so Maruyama Park and the Philosopher’s Path will be at their best…`;
const TURIN_LINE = "Here’s a slow two-day plan, starting Saturday with a long lunch in San Salvario.";

// The lock screen iOS draws for a finished reply; the app's part is only the title and body it posts.
function LockScreenStandIn({ isExpanded }: { isExpanded: boolean }): React.ReactElement {
  const colors = useThemeColors();
  const glow = (left: number, top: number, color: string): React.ReactElement => (
    <View
      style={{ position: "absolute", left, top, width: 120, height: 120, borderRadius: 999, backgroundColor: color, boxShadow: `0 0 160px 110px ${color}` }}
    />
  );
  return (
    <View className="flex-1" style={{ overflow: "hidden", backgroundColor: colors.gray6 }}>
      <StatusBar hidden />
      {glow(40, 120, "rgba(0, 136, 255, 0.16)")}
      {glow(250, 560, "rgba(255, 141, 40, 0.16)")}
      <View
        className="flex-row items-center justify-between"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 54, paddingTop: 18, paddingRight: 32, paddingLeft: 40 }}
      >
        <Text className="font-sans text-subhead font-semibold text-foreground">Carrier</Text>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Signal size={17} color={colors.foreground} strokeWidth={2.4} />
          <Wifi size={17} color={colors.foreground} strokeWidth={2.4} />
          <BatteryFull size={24} color={colors.foreground} strokeWidth={1.8} />
        </View>
      </View>
      <View className="items-center" style={{ position: "absolute", top: 64, left: 0, right: 0 }}>
        <Lock size={16} color={colors.foreground} strokeWidth={2.4} />
        <Text className="font-sans text-headline font-semibold text-foreground" style={{ marginTop: 10 }}>
          Tuesday, December 1
        </Text>
        <Text className="font-sans text-foreground" style={{ fontSize: 96, lineHeight: 104, fontWeight: "600", letterSpacing: -3 }}>
          9:41
        </Text>
      </View>
      {isExpanded ? (
        <>
          <Banner title="Turin weekend plan" when="12m ago" body={TURIN_LINE} top={590} />
          <Scrim />
          <Banner title="Cherry blossoms in Kyoto" when="now" body={KYOTO_MORE} top={238} />
          <GlassOrb
            variant="regular"
            borderRadius={22}
            style={{ position: "absolute", top: 404, left: 10, width: 250, boxShadow: NOTIFICATION_RING }}
          >
            <View className="flex-row items-center justify-between" style={{ minHeight: 48, paddingHorizontal: 16 }}>
              <Text className="font-sans text-body text-foreground">Reply</Text>
              <Reply size={19} color={colors.foreground} strokeWidth={2} />
            </View>
          </GlassOrb>
        </>
      ) : (
        <>
          <StackPlate top={600} inset={30} opacity={0.35} />
          <StackPlate top={591} inset={20} opacity={0.6} />
          <Banner title="Cherry blossoms in Kyoto" when="now" body={KYOTO_LINE} top={556} />
          <Banner title="Turin weekend plan" when="12m ago" body={TURIN_LINE} top={690} />
        </>
      )}
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Overlays · selecting text": () => (
    <ChatFrame name="select" turns={SCRAPER}>
      <SelectionStandIn page="first" />
    </ChatFrame>
  ),
  "Overlays · selecting text · more": () => (
    <ChatFrame name="select-more" turns={SCRAPER}>
      <SelectionStandIn page="more" />
    </ChatFrame>
  ),
  "Overlays · message menu": () => (
    <ChatFrame name="message-menu" turns={SCRAPER}>
      <MessageMenuStandIn />
    </ChatFrame>
  ),
  "Overlays · link menu": () => (
    <ChatFrame name="link-menu" turns={KYOTO}>
      <LinkMenuStandIn />
    </ChatFrame>
  ),
  "Overlays · more menu": () => (
    <ChatFrame name="more-menu" turns={SCRAPER}>
      <ChatActionsMenu visible chatId={asChatId("overlays-more-menu")} onClose={noop} onDeleted={noop} />
    </ChatFrame>
  ),
  "Overlays · toast info": () => (
    <ChatFrame name="toast-info" turns={SCRAPER}>
      <HeldToast options={TOAST_INFO} />
    </ChatFrame>
  ),
  "Overlays · toast warning": () => (
    <ChatFrame name="toast-warning" turns={SCRAPER}>
      <HeldToast options={TOAST_WARNING} />
    </ChatFrame>
  ),
  "Overlays · toast error": () => (
    <ChatFrame name="toast-error" turns={SCRAPER} draft="Can you add retries with backoff to the scraper?">
      <HeldToast options={TOAST_ERROR} />
    </ChatFrame>
  ),
  "Toasts · catalog": () => <Catalog />,
  "Toasts · session expired": () => <WithToast base="Onboarding · welcome" options={TOAST_SESSION} />,
  "Toasts · PDF trimmed": () => (
    <ChatFrame
      name="pdf-trimmed"
      withPdf
      isStreaming
      isAtStart
      threadOffset={TOAST_CLEARANCE}
      turns={[
        { role: "user", content: "What are the termination clauses, and what does leaving early cost?" },
        { role: "assistant", content: "", status: "pending" },
      ]}
    >
      <HeldToast options={TOAST_TRIMMED} />
    </ChatFrame>
  ),
  "Toasts · couldn't send": () => (
    <ChatFrame name="send-failed" turns={KYOTO_FAILED} isAtStart threadOffset={TOAST_CLEARANCE} draft="Plan a 3-day trip to Kyoto in early April on a moderate budget.">
      <HeldToast options={TOAST_SEND_FAILED} />
    </ChatFrame>
  ),
  "Toasts · chat deleted with undo": () => <DrawerToastFrame />,
  "Toasts · couldn't send · AX3": () => (
    <ChatFrame name="send-failed-ax3" turns={KYOTO_FAILED} isAtStart threadOffset={AX3_TOAST_CLEARANCE} draft="Plan a 3-day trip to Kyoto in early April on a moderate budget.">
      <HeldToast options={TOAST_SEND_FAILED} />
    </ChatFrame>
  ),
  "System · storage error (proposal)": () => <StorageErrorScreen onRetry={noop} />,
  "System · link can't be opened": () => <LinkFailedFrame />,
  "System · camera denied": () => <WithToast base="Home · empty" options={TOAST_CAMERA} />,
  "System · notifications denied": () => <WithToast base="Settings · top" options={TOAST_NOTIFY_OFF} />,
  "System · notify ask": () => <WithToast base="Home · empty" options={TOAST_ASK} />,
  "System · answer notification": () => <LockScreenStandIn isExpanded={false} />,
  "System · answer notification, Reply": () => <LockScreenStandIn isExpanded />,
  "System · excerpt turn sent": () => (
    <ChatFrame
      name="excerpt"
      isStreaming
      threadOffset={EXCERPT_OFFSET}
      turns={[
        { role: "assistant", content: SCRAPER_ANSWER },
        { role: "user", content: DEEP_DIVE, sentWithWebSearch: true },
        { role: "assistant", content: "", status: "pending" },
      ]}
    />
  ),
};

// An unknown link: the shared notice under the header that stays on /c.
function LinkFailedFrame(): React.ReactElement {
  const queryClient = useQueryClient();
  useState(() => {
    queryClient.setQueryData(queryKeys.cloudModels(), CLOUD);
    return null;
  });
  return (
    <View className="flex-1 bg-background">
      <NoticeScreen
        icon={Link2Off}
        title="This link can’t be opened"
        body="It may be incomplete, or made for a newer version of Quock."
        actionLabel="New Chat"
        onAction={noop}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
    </View>
  );
}
