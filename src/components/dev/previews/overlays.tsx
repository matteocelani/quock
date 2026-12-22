// Dev only: the Overlays frames. Chat frames mount the real ChatHome and header on a seeded cache (no network, no DB
// writes); the Toasts and System lanes reuse them. What iOS draws itself (edit menu, context menus) is a stand-in drawn here.

import { useQueryClient } from "@tanstack/react-query";
import Compass from "lucide-react-native/icons/compass";
import Globe from "lucide-react-native/icons/globe";
import LinkIcon from "lucide-react-native/icons/link";
import ShareIcon from "lucide-react-native/icons/share";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { ChatHome } from "@/components/chat/ChatHome";
import { usePreviewFlag } from "@/components/dev/usePreviewFlag";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { Menu, MenuBar, type MenuSection } from "@/components/patterns/Menu";
import type { DbAttachment, DbChat, DbMessage, DbMessageSource, MessageRole, MessageStatus } from "@/lib/db/types";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import { modelReadyToast, partialAttachToast, sendFailedToast } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { asAttachmentId, asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { CloudModel } from "@/modules/models/api/models";

const NOW = 1_800_000_000_000;
const HOLD_MS = 86_400_000;
const MODEL = "glm-5.3";
const noop = (): void => undefined;

export interface Turn {
  role: MessageRole;
  content: string;
  sentWithWebSearch?: boolean;
  status?: MessageStatus;
  sources?: readonly string[];
}

const SCRAPER_USER = "Processes or threads for a small web scraper?";
export const SCRAPER_ANSWER = [
  "For a scraper, threads are usually the better fit. Most of the time goes to waiting on the network, not the CPU, and threads overlap that waiting cheaply.",
  "Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.",
  "Reach for processes only if parsing gets heavy: they sidestep Python’s GIL, and one crash won’t take the rest down.",
].join("\n\n");
export const KYOTO_USER = "When do the cherry blossoms peak in Kyoto?";
const KYOTO_ANSWER =
  "Usually **late March to early April**. The [Japan Meteorological Agency](https://www.jma.go.jp) puts full bloom between March 28 and April 6 this year.\n\nShady spots like the Philosopher’s Path and Maruyama Park tend to peak a few days later than the city center.";

const SCRAPER: readonly Turn[] = [
  { role: "user", content: SCRAPER_USER, sentWithWebSearch: true },
  { role: "assistant", content: SCRAPER_ANSWER },
];
const KYOTO: readonly Turn[] = [
  { role: "user", content: KYOTO_USER, sentWithWebSearch: true },
  { role: "assistant", content: KYOTO_ANSWER, sources: ["jma.go.jp", "japan-guide.com", "kyoto.travel", "sakura.weathermap.jp", "kyoto.jp"] },
];

export const CLOUD: CloudModel[] = [{ name: MODEL, description: "Z.ai’s best model for coding", isRecommended: true }];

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
    // The frame's state: the lease went past the text budget.
    isTextTrimmed: true,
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
  hasPdf?: boolean;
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
export function ChatFrame({
  name,
  turns,
  hasPdf = false,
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
      attachmentsByMessage: new Map(hasPdf ?[[asMessageId(1), [pdfOf(1)]]] : []),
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
      <ChatHeader chatId={chatId} onNewChat={noop} />
      {children}
    </View>
  );
}

interface HeldToastProps {
  options: ToastOptions;
}

// Holds a toast on screen for the frame: the store would otherwise dismiss it after its own 3 to 6 seconds.
export function HeldToast({ options }: HeldToastProps): null {
  const toast = useToast();
  useEffect(() => {
    toast({ ...options, duration: HOLD_MS });
  }, [toast, options]);
  return null;
}

// The Overlays frames' toasts; the catalogue (65-toasts.html) is the source of truth for their wording.
const TOAST_INFO = modelReadyToast("qwen3.5:2b", "1.6 GB", noop);
const TOAST_WARNING = partialAttachToast(2, 5, true, ATTACHMENT_SELECTION_LIMIT);
const TOAST_SEND_FAILED = sendFailedToast(noop);

// Stand-ins for what iOS draws. Values are the frames' own (60-overlays.html, 70-system.html).
const LIFT_SHADOW = "0 10px 30px rgba(0, 0, 0, 0.18)";
// Over the header and composer, as the system draws it.
const STAND_IN_LAYER = { ...StyleSheet.absoluteFillObject, zIndex: 60 };

export function Scrim(): React.ReactElement {
  const colors = useThemeColors();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSheet }]} />;
}

interface StandInMenuProps {
  items: MenuSection;
  top: number;
  side: "left" | "right";
}

// The system context menu, drawn with the app's own Menu: glass, 250 wide, 44pt rows, the symbol trailing.
function StandInMenu({ items, top, side }: StandInMenuProps): React.ReactElement {
  return <Menu sections={[items]} style={{ position: "absolute", top, [side]: 16 }} />;
}

const SELECTION_PAGES = {
  first: ["Copy", "Select All", "Look Up", "Translate"],
  more: ["Share…", "Deep Dive", "Search the Web"],
} as const;

// Where "GIL" lands in the reply on this simulator (SF Pro wraps the paragraph as iOS does); measured, not computed.
// The frame keeps 53pt from the menu's top to the selected line's top.
const EDIT_MENU_LIFT = 53;
const GIL_BOX = { left: 145.5, top: 429, width: 24, height: 24 };

interface SelectionStandInProps {
  page: keyof typeof SELECTION_PAGES;
}

// The selection on "GIL" with its handles, and the edit menu above it.
function SelectionStandIn({ page }: SelectionStandInProps): React.ReactElement {
  const colors = useThemeColors();
  const isMore = page === "more";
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
        <MenuBar
          actions={SELECTION_PAGES[page].map((label) => ({ label, onPress: noop }))}
          {...(isMore ? { onPreviousPage: noop } : { onNextPage: noop })}
        />
      </View>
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
          { label: "Open", icon: Compass, onPress: noop },
          { label: "Copy Link", icon: LinkIcon, onPress: noop },
          { label: "Share…", icon: ShareIcon, onPress: noop },
        ]}
      />
    </View>
  );
}

// Without the native module (the simulator), the real fallback menu opens on the sent bubble.
function MessageMenuFrame(): React.ReactElement {
  usePreviewFlag("shouldOpenMessageMenu", true);
  return <ChatFrame name="message-menu" turns={SCRAPER} />;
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
  "Overlays · message menu": () => <MessageMenuFrame />,
  "Overlays · link menu": () => (
    <ChatFrame name="link-menu" turns={KYOTO}>
      <LinkMenuStandIn />
    </ChatFrame>
  ),
  "Overlays · more menu": () => (
    <ChatFrame name="more-menu" turns={SCRAPER}>
      <ChatActionsMenu isOpen chatId={asChatId("overlays-more-menu")} onClose={noop} onDeleted={noop} />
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
      <HeldToast options={TOAST_SEND_FAILED} />
    </ChatFrame>
  ),
};
