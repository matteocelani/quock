// Dev only: the Overlays, Toasts and System frames. Chat frames mount the real ChatHome on a seeded cache (no network,
// no DB writes). Native menus (edit menu, message menu, link menu) are drawn by iOS on a long-press: the frame mounts
// the real thread, and the selection frames pre-select "GIL" so the handles can be compared.

import { useQueryClient } from "@tanstack/react-query";
import Link2Off from "lucide-react-native/icons/link-2-off";
import React, { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHome } from "@/components/chat/ChatHome";
import { NoticeScreen } from "@/components/global/NoticeScreen";
import { StorageErrorScreen } from "@/components/global/StorageErrorScreen";
import { ToastCapsule } from "@/components/global/ToastContext";
import { devPreviewSelection } from "@/components/global/previewSelection";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import type { ChatSummary, DbAttachment, DbChat, DbMessage, MessageRole } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import {
  cameraDeniedToast,
  notificationsDeniedToast,
  notifyAskToast,
} from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { asAttachmentId, asChatId, asMessageId } from "@/lib/types/ids";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { SettingsView } from "@/components/settings/SettingsView";
import type { UseChatData } from "@/modules/chat/hooks/useChat";

const NOW = 1_800_000_000_000;
const HOLD_MS = 86_400_000;
const CHAT = asChatId("overlays-preview");

interface Turn {
  role: MessageRole;
  content: string;
  sentWithWebSearch?: boolean;
}

const SCRAPER_USER = "Processes or threads for a small web scraper?";
const SCRAPER_P3 =
  "Reach for processes only if parsing gets heavy: they sidestep Python’s GIL, and one crash won’t take the rest down.";
const SCRAPER_ANSWER = [
  "For a scraper, threads are usually the better fit. Most of the time goes to waiting on the network, not the CPU, and threads overlap that waiting cheaply.",
  "Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.",
  SCRAPER_P3,
].join("\n\n");
const KYOTO_USER = "When do the cherry blossoms peak in Kyoto?";
const KYOTO_ANSWER =
  "Usually **late March to early April**. The [Japan Meteorological Agency](https://www.jma.go.jp) puts full bloom between March 28 and April 6 this year.\n\nShady spots like the Philosopher’s Path and Maruyama Park tend to peak a few days later than the city center.";

const SCRAPER: readonly Turn[] = [
  { role: "user", content: SCRAPER_USER, sentWithWebSearch: true },
  { role: "assistant", content: SCRAPER_ANSWER },
];
const KYOTO: readonly Turn[] = [
  { role: "user", content: KYOTO_USER, sentWithWebSearch: true },
  { role: "assistant", content: KYOTO_ANSWER },
];

function chatOf(title: string): DbChat {
  return {
    id: CHAT,
    title,
    createdAt: NOW,
    updatedAt: NOW,
    syncedAt: null,
    model: "glm-5.3",
    thinkEnabled: false,
    webSearchEnabled: true,
    parentChatId: null,
    parentMessageId: null,
  };
}

function messageOf(id: number, turn: Turn): DbMessage {
  const isUser = turn.role === "user";
  return {
    id: asMessageId(id),
    chatId: CHAT,
    role: turn.role,
    content: turn.content,
    thinking: null,
    model: isUser ? null : "glm-5.3",
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: turn.sentWithWebSearch ?? false,
    hasReadWeb: false,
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

interface SeededProps {
  turns: readonly Turn[];
  title?: string;
  withPdf?: boolean;
  children?: React.ReactNode;
}

// The cache is seeded before the first render so the real screen never reads the database.
function Seeded({ turns, title = "Preview", withPdf = false, children }: SeededProps): React.ReactElement {
  const queryClient = useQueryClient();
  useState(() => {
    const messages = turns.map((turn, i) => messageOf(i + 1, turn));
    const data: UseChatData = {
      chat: chatOf(title),
      messages,
      attachmentsByMessage: new Map(withPdf ? [[asMessageId(1), [pdfOf(1)]]] : []),
    };
    queryClient.setQueryData(queryKeys.chat(CHAT), data);
    queryClient.setQueryDefaults(queryKeys.chat(CHAT), {
      staleTime: Infinity,
      queryFn: (): UseChatData => data,
    });
    return null;
  });
  return (
    <>
      <ChatHome chatId={CHAT} />
      {children}
    </>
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

function selectionOf(source: string, word: string): [number, number] {
  return [source.indexOf(word), word.length];
}

function SelectingFrame(): React.ReactElement {
  // The first native segment holds the whole reply, so the offset is the word's place in the joined paragraphs.
  devPreviewSelection.current = selectionOf(SCRAPER_ANSWER, "GIL");
  return <Seeded turns={SCRAPER} />;
}

const TOAST_INFO: ToastOptions = {
  title: "Model downloaded",
  description: "qwen3.5:2b · 1.6 GB · runs offline",
  tone: "success",
  action: { label: "Use", onPress: (): void => undefined },
};
const TOAST_WARNING: ToastOptions = {
  title: "Only 2 of 5 files attached",
  description: "A message carries up to 8 attachments.",
  tone: "warning",
};
const TOAST_ERROR: ToastOptions = {
  title: "Couldn't send.",
  description: "Check your connection. Your text is back in the composer.",
  tone: "error",
  action: { label: "Try Again", onPress: (): void => undefined },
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
const TOAST_UNDO: ToastOptions = {
  title: "Chat deleted",
  tone: "success",
  action: { label: "Undo", onPress: (): void => undefined },
};
const TOAST_CAMERA = cameraDeniedToast();
const TOAST_NOTIFY_OFF = notificationsDeniedToast();
const TOAST_ASK = notifyAskToast("Cherry blossoms in Kyoto", (): void => undefined);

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

const DRAWER_CHATS: readonly [string, string, boolean][] = [
  ["Weekly meal plan for two", "", true],
  ["Cherry blossoms in Kyoto", "", false],
  ["Best way to cook rice", "", false],
  ["Regex to validate an email address", "", false],
];

// The drawer's own panel, full width: the frame shows the toast spanning the drawer.
function DrawerFrame(): React.ReactElement {
  const queryClient = useQueryClient();
  useState(() => {
    const rows: ChatSummary[] = DRAWER_CHATS.map(([title, excerpt, isPinned], i) => ({
      id: asChatId(`drawer-${i}`),
      title,
      excerpt,
      updatedAt: NOW - i * 3_600_000,
      sizeBytes: 1024,
      isPinned,
      parentChatId: null,
      isUnread: false,
    }));
    queryClient.setQueryData(queryKeys.chats(), rows);
    queryClient.setQueryDefaults(queryKeys.chats(), { staleTime: Infinity, queryFn: (): ChatSummary[] => rows });
    return null;
  });
  return (
    <Blank>
      <ChatHistoryPanel isOpen onClose={(): void => undefined} onSelectChat={(): void => undefined} onNewChat={(): void => undefined} />
      <HeldToast options={TOAST_UNDO} />
    </Blank>
  );
}

function Blank({ children }: { children: React.ReactNode }): React.ReactElement {
  return <View className="flex-1 bg-background">{children}</View>;
}

function MoreMenuFrame(): React.ReactElement {
  return (
    <Seeded turns={SCRAPER}>
      <FloatingHeader chatId={CHAT} onNewChat={(): void => undefined} />
      <ChatActionsMenu visible chatId={CHAT} onClose={(): void => undefined} onDeleted={(): void => undefined} />
    </Seeded>
  );
}

function ExcerptTurnFrame(): React.ReactElement {
  const deepDive = `Expand on this in depth — detail, reasoning, examples, caveats:\n\n“Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.”`;
  return (
    <Seeded
      turns={[
        { role: "user", content: SCRAPER_USER },
        { role: "assistant", content: SCRAPER_ANSWER },
        { role: "user", content: deepDive, sentWithWebSearch: true },
      ]}
    />
  );
}

// The two lock-screen frames are drawn by iOS; this is the app side: the banner text the module posts.
function NotificationFrame({ isExpanded }: { isExpanded: boolean }): React.ReactElement {
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: 240, paddingHorizontal: 10, gap: 12 }}>
      <View className="rounded-3xl bg-card" style={{ padding: 14, gap: 2 }}>
        <Text className="font-sans text-subhead font-semibold text-foreground">Cherry blossoms in Kyoto</Text>
        <Text className="font-sans text-subhead text-foreground" numberOfLines={isExpanded ? undefined : 2}>
          {isExpanded
            ? "Peak bloom usually lands in the first week of April, a few days later than in Tokyo. For 2027 the forecasts point to April 2–6, so Maruyama Park and the Philosopher’s Path will be at their best…"
            : "Peak bloom usually lands in the first week of April, a few days later than in Tokyo."}
        </Text>
      </View>
      {isExpanded ? (
        <View className="rounded-2xl bg-card" style={{ width: 250, minHeight: 48, padding: 14 }}>
          <Text className="font-sans text-body text-foreground">Reply</Text>
        </View>
      ) : null}
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Overlays · selecting text": () => <SelectingFrame />,
  "Overlays · selecting text · more": () => <SelectingFrame />,
  "Overlays · message menu": () => <Seeded turns={SCRAPER} />,
  "Overlays · link menu": () => <Seeded turns={KYOTO} />,
  "Overlays · more menu": () => <MoreMenuFrame />,
  "Overlays · toast info": () => (
    <Seeded turns={SCRAPER}>
      <HeldToast options={TOAST_INFO} />
    </Seeded>
  ),
  "Overlays · toast warning": () => (
    <Seeded turns={SCRAPER}>
      <HeldToast options={TOAST_WARNING} />
    </Seeded>
  ),
  "Overlays · toast error": () => (
    <Seeded turns={SCRAPER}>
      <HeldToast options={TOAST_ERROR} />
    </Seeded>
  ),
  "Toasts · catalog": () => <Catalog />,
  "Toasts · session expired": () => (
    <Blank>
      <HeldToast options={TOAST_SESSION} />
    </Blank>
  ),
  "Toasts · PDF trimmed": () => (
    <Seeded
      withPdf
      turns={[{ role: "user", content: "What are the termination clauses, and what does leaving early cost?" }]}
    >
      <HeldToast options={TOAST_TRIMMED} />
    </Seeded>
  ),
  "Toasts · couldn't send": () => (
    <Seeded turns={KYOTO}>
      <HeldToast options={TOAST_ERROR} />
    </Seeded>
  ),
  "Toasts · chat deleted with undo": () => <DrawerFrame />,
  "Toasts · couldn't send · AX3": () => (
    <Seeded turns={KYOTO}>
      <HeldToast options={TOAST_ERROR} />
    </Seeded>
  ),
  "System · storage error (proposal)": () => <StorageErrorScreen onRetry={(): void => undefined} />,
  "System · link can't be opened": () => (
    <NoticeScreen
      icon={Link2Off}
      title="This link can’t be opened"
      body="It may be incomplete, or made for a newer version of Quock."
      actionLabel="New Chat"
      onAction={(): void => undefined}
    />
  ),
  "System · camera denied": () => (
    <Seeded turns={[]}>
      <HeldToast options={TOAST_CAMERA} />
    </Seeded>
  ),
  "System · notifications denied": () => (
    <Blank>
      <SettingsView userName="Alex Morgan" userEmail="alex@example.com" />
      <HeldToast options={TOAST_NOTIFY_OFF} />
    </Blank>
  ),
  "System · notify ask": () => (
    <Seeded turns={[]}>
      <HeldToast options={TOAST_ASK} />
    </Seeded>
  ),
  "System · answer notification": () => <NotificationFrame isExpanded={false} />,
  "System · answer notification, Reply": () => <NotificationFrame isExpanded />,
  "System · excerpt turn sent": () => <ExcerptTurnFrame />,
};

