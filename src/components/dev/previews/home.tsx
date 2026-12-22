// Dev only: the Home frames and the user-side Conversation frames, each rendering the production components with mock data.

import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import Plus from "lucide-react-native/icons/plus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AttachPanelView } from "@/components/chat/AttachSheet";
import { ChatHome } from "@/components/chat/ChatHome";
import { ComposerView } from "@/components/chat/ComposerView";
import { EmptyState } from "@/components/chat/EmptyState";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { PREVIEW_PROFILE } from "@/components/dev/previews/previewProfile";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";
import type { DbAttachment, DbChat, DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asAttachmentId, asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { CloudModel } from "@/modules/models/api/models";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { laterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";
import type { UiAttachment } from "@/modules/chat/types";
import {
  espressoArt,
  lakeArt,
  livingRoomArt,
  receiptArt,
  whiteboardArt,
} from "@/components/dev/previews/home-art";

const noop = (): void => undefined;
const GREETING = "Good morning, Alex";

interface SceneConfig {
  model?: { name: string; isOnDevice: boolean } | null;
  greeting?: string;
  text?: string;
  hasSearch?: boolean;
  isSearchOn?: boolean;
  hasThinking?: boolean;
  isThinkingOn?: boolean;
  attachments?: UiAttachment[];
  isTotalTooLarge?: boolean;
  isPanelOpen?: boolean;
  isPanelFull?: boolean;
  isPanelThinkingAvailable?: boolean;
  isDropTarget?: boolean;
  isEditing?: boolean;
  // Focuses the field so the keyboard comes up, as the keyboard frames draw it.
  isFocused?: boolean;
  // Replaces the hero (the conversation frames show a thread instead).
  thread?: React.ReactNode;
  overlay?: React.ReactNode;
}

// Home as ChatHome lays it out: the hero in the room the composer and keyboard leave, the composer over it.
function HomeScene({
  model = { name: "glm-5.3", isOnDevice: false },
  greeting = GREETING,
  text = "",
  hasSearch = true,
  isSearchOn = true,
  hasThinking = true,
  isThinkingOn = false,
  attachments = [],
  isTotalTooLarge = false,
  isPanelOpen = false,
  isPanelFull = false,
  isPanelThinkingAvailable = true,
  isDropTarget = false,
  isEditing = false,
  isFocused = false,
  thread,
  overlay,
}: SceneConfig): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string>(text);
  // Opened after the first frame, as a tap opens it: the + panel's system glass, mounted with the screen's first frame, draws blank.
  const [isOpen, setIsOpen] = useState<boolean>(false);
  // The panel unfolds out of +, which sits a known distance above the card's foot.
  const [cardHeight, setCardHeight] = useState<number>(0);
  useEffect(() => {
    if (isPanelOpen) setIsOpen(true);
  }, [isPanelOpen]);
  const [isSearch, setIsSearch] = useState<boolean>(isSearchOn);
  const [isThinking, setIsThinking] = useState<boolean>(isThinkingOn);
  const [composerHeight, setComposerHeight] = useState<number>(96);
  const [fieldGrowth, setFieldGrowth] = useState<number>(0);
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  const keyboardHeight = useKeyboardState((s) => s.height);
  const room = homeHeroRoom({
    top: insets.top + componentLayout.floatingHeader.orbHeight,
    composerHeight,
    fieldGrowth,
    keyboardHeight: isKeyboardVisible ? keyboardHeight : 0,
    safeBottom: insets.bottom,
    isCrowded: isOpen && attachments.length > 0,
  });
  const isLocal = model?.isOnDevice === true;
  return (
    <View className="flex-1 bg-background">
      {thread ?? <EmptyState isCompact={isKeyboardVisible || isOpen} room={room} heroOverride={{ title: greeting, subtitle: "What can I help with?" }} />}
      <FloatingHeaderView
        modelName={model === null ? null : model.name}
        isOnDevice={isLocal}
        isNewChat={thread === undefined}
        isChatPending={false}
        profile={PREVIEW_PROFILE}
        onOpenChats={noop}
        onOpenModelPicker={noop}
        onMore={noop}
        onNewChat={noop}
      />
      <ComposerView
        text={draft}
        onChangeText={setDraft}
        isEditing={isEditing}
        onStopEdit={noop}
        attachments={attachments}
        isTotalTooLarge={isTotalTooLarge}
        onRemoveAttachment={noop}
        isAttachOpen={isOpen}
        onToggleAttach={(): void => setIsOpen((v) => !v)}
        cardHeight={cardHeight}
        onCardHeightChange={setCardHeight}
        panel={
          isOpen ? (
            <AttachPanelView
              isFull={isPanelFull}
              hasThinking={isPanelThinkingAvailable}
              isThinkingOn={isThinking}
              thinkingSubtitle={isPanelThinkingAvailable ? "Reason step by step before replying" : `Not available with ${model?.name ?? "this model"}`}
              onCamera={noop}
              onPhotos={noop}
              onFiles={noop}
              onToggleThinking={setIsThinking}
            />
          ) : null
        }
        hasWebSearch={hasSearch && !isLocal}
        isSearchOn={isSearch}
        onToggleSearch={(): void => setIsSearch((v) => !v)}
        hasThinking={hasThinking}
        isThinkingOn={isThinking}
        onToggleThinking={(): void => setIsThinking((v) => !v)}
        isStopMode={false}
        isSendEnabled={draft.trim().length > 0 && model !== null && !isTotalTooLarge && !attachments.some((a) => a.status === "invalid")}
        onSend={noop}
        onSubmit={noop}
        isModelMissing={model === null}
        onPickModel={noop}
        shouldShowDisclaimer={thread === undefined}
        isDropTarget={isDropTarget}
        onHeightChange={setComposerHeight}
        onFieldGrowthChange={setFieldGrowth}
        {...(isFocused ? { focusSignal: 1 } : {})}
      />
      {overlay}
    </View>
  );
}

const DRAG_SHADOW = "0 18px 40px rgba(0, 0, 0, 0.28), 0 0 0 0.5px rgba(0, 0, 0, 0.08)";
const BADGE_SHADOW = "0 2px 6px rgba(0, 0, 0, 0.2)";

// iOS draws a dragged photo and its green copy badge itself; this stand-in draws them where the frame does.
function DraggedPhoto(): React.ReactElement {
  const c = useThemeColors();
  const blob = (left: number, top: number, width: number, height: number, color: string): React.ReactElement => (
    <View style={{ position: "absolute", left, top, width, height, borderRadius: 999, backgroundColor: color }} />
  );
  return (
    <>
      <View
        pointerEvents="none"
        style={{ position: "absolute", left: 196, bottom: 112, width: 128, height: 96, borderRadius: 16, overflow: "hidden", backgroundColor: c.cyan, boxShadow: DRAG_SHADOW, zIndex: 70 }}
      >
        {blob(22, 14, 20, 20, c.yellow)}
        {blob(-40, 46, 140, 90, c.mint)}
        {blob(36, 56, 150, 90, c.green)}
      </View>
      <View
        pointerEvents="none"
        className="items-center justify-center"
        style={{ position: "absolute", left: 310, bottom: 192, width: 26, height: 26, borderRadius: 999, backgroundColor: c.green, boxShadow: BADGE_SHADOW, zIndex: 71 }}
      >
        <Plus size={16} color={c.primaryForeground} strokeWidth={3} />
      </View>
    </>
  );
}

function useArt(): {
  lake: string;
  receipt: string;
  receiptFill: string;
  espresso: string;
  livingRoom: string;
  whiteboard: string;
} {
  const c = useThemeColors();
  return {
    lake: lakeArt(c),
    receipt: receiptArt(c, c.gray4),
    receiptFill: receiptArt(c, c.gray3),
    espresso: espressoArt(c),
    livingRoom: livingRoomArt(c),
    whiteboard: whiteboardArt(c),
  };
}

const photo = (id: string, name: string, uri: string, over: Partial<UiAttachment> = {}): UiAttachment => ({
  id,
  filename: name,
  uri,
  mimeType: "image/jpeg",
  sizeBytes: 3_000_000,
  status: "ready",
  ...over,
});

const file = (id: string, name: string, sizeBytes: number, over: Partial<UiAttachment> = {}): UiAttachment => ({
  id,
  filename: name,
  uri: `file:///${name}`,
  mimeType: "application/pdf",
  sizeBytes,
  status: "ready",
  ...over,
});

interface WithArtProps {
  render: (art: ReturnType<typeof useArt>) => React.ReactElement;
}

function WithArt({ render }: WithArtProps): React.ReactElement {
  return render(useArt());
}

const CHAT = asChatId("preview-chat");
const MODEL = "glm-5.3";
const SEED_NOW = 1_800_000_000_000;
const MESSAGE_AGE_MS = 10 * 60 * 1000;
const OVERLAY_DELAY_MS = 1200;
const message = (id: number, content: string, over: Partial<DbMessage> = {}): DbMessage => ({
  id: asMessageId(id),
  chatId: CHAT,
  role: "user",
  content,
  thinking: null,
  model: null,
  createdAt: Date.now() - MESSAGE_AGE_MS,
  updatedAt: Date.now() - MESSAGE_AGE_MS,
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
  ...over,
});
const dbFile = (id: number, messageId: number, filename: string, mimeType: string, sizeBytes: number, uri: string | null, textContent: string | null): DbAttachment => ({
  id: asAttachmentId(id),
  messageId: asMessageId(messageId),
  filename,
  mimeType,
  data: new Uint8Array(0),
  uri,
  sizeBytes,
  textContent,
  derivedFrom: null,
  isTextTrimmed: false,
});

// The user-side Conversation frames: the real ChatHome under the real header, fed from a seeded cache (no network, no DB).
interface SeedTurn {
  role: "user" | "assistant";
  content: string;
  thinkingSeconds?: number;
  sentWithWebSearch?: boolean;
  sentWithThink?: boolean;
  webSearchFailed?: boolean;
}

interface SeededChatProps {
  name: string;
  turns: readonly SeedTurn[];
  isThinkingOn?: boolean;
  attachments?: (chat: ChatId) => ReadonlyMap<MessageId, DbAttachment[]>;
  // The user turn being edited and the text the composer holds for it.
  edit?: { messageId: number; text: string };
  overlay?: (isOpen: boolean) => React.ReactNode;
}

// Pins the value and answers any refetch with it, so an invalidation never falls through to the empty database.
function pin<T>(client: QueryClient, key: QueryKey, value: T): void {
  client.setQueryData(key, value);
  client.setQueryDefaults(key, { staleTime: Infinity, queryFn: (): T => value });
}

function seedRow(chatId: ChatId, id: number, turn: SeedTurn): DbMessage {
  const isUser = turn.role === "user";
  const thinkingStart = turn.thinkingSeconds !== undefined ? SEED_NOW : null;
  return {
    ...message(id, turn.content),
    chatId,
    role: turn.role,
    model: isUser ? null : MODEL,
    thinking: turn.thinkingSeconds !== undefined ? "Reading the request." : null,
    thinkingTimeStart: thinkingStart,
    thinkingTimeEnd: thinkingStart === null ? null : thinkingStart + (turn.thinkingSeconds ?? 0) * 1000,
    sentWithWebSearch: turn.sentWithWebSearch ?? false,
    // The frames draw a search that ran, so the user row carries the mark the app reads for one.
    hasReadWeb: turn.sentWithWebSearch ?? false,
    sentWithThink: turn.sentWithThink ?? false,
    webSearchFailed: turn.webSearchFailed ?? false,
  };
}

function SeededChat({ name, turns, isThinkingOn = false, attachments, edit, overlay }: SeededChatProps): React.ReactElement {
  const queryClient = useQueryClient();
  const chatId = asChatId(`preview-home-${name}`);
  useState(() => {
    const chat: DbChat = {
      id: chatId,
      title: "Preview",
      createdAt: SEED_NOW,
      updatedAt: SEED_NOW,
      syncedAt: null,
      model: MODEL,
      thinkEnabled: isThinkingOn,
      webSearchEnabled: true,
      parentChatId: null,
      parentMessageId: null,
    };
    const data: UseChatData = {
      chat,
      messages: turns.map((turn, i) => seedRow(chatId, i + 1, turn)),
      attachmentsByMessage: attachments?.(chatId) ?? new Map(),
    };
    pin(queryClient, queryKeys.chat(chatId), data);
    pin(queryClient, queryKeys.messageExtras(chatId), new Map());
    pin(queryClient, queryKeys.chatModel(chatId), MODEL);
    pin(queryClient, queryKeys.chatComposerModes(chatId), { thinkEnabled: isThinkingOn, webSearchEnabled: true });
    pin<CloudModel[]>(queryClient, queryKeys.cloudModels(), [{ name: MODEL }]);
    pin(queryClient, queryKeys.modelCapabilities(MODEL), ["completion", "tools", "thinking", "vision"]);
    return null;
  });
  const start = useEditMessageStore((s) => s.startEdit);
  const stop = useEditMessageStore((s) => s.stopEdit);
  const editId = edit?.messageId;
  const editText = edit?.text ?? "";
  useEffect(() => {
    if (editId === undefined) return undefined;
    start({ chatId, messageId: asMessageId(editId), content: editText });
    return stop;
  }, [chatId, editId, editText, start, stop]);
  // The sheet comes up once the edit has focused the field, as after a tap on send, so it can put the keyboard away.
  const [isOverlayUp, setIsOverlayUp] = useState<boolean>(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOverlayUp(true), OVERLAY_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View className="flex-1 bg-background">
      <ChatHome chatId={chatId} shouldOpenAtStart={edit === undefined} />
      <ChatHeader chatId={chatId} onNewChat={noop} />
      {overlay?.(isOverlayUp)}
    </View>
  );
}

const LONG_TEXT =
  "Can you tighten the intro of my talk? Hi everyone, and thanks for having me. I'm Alex Morgan, and for the past six years I've been building mobile apps, first at a small agency in Lisbon, then at a health startup where I led a team of four engineers. Today I want to talk about something that took me far too long to learn: the fastest way to ship is often to slow down at the start. I'll show you three projects where a week of planning saved us a month, and one where skipping it cost us a launch.";
const RECEIPTS_ANSWER =
  "Yes, both are on invoice **2026-031** (page 12), and the totals match:\n\n- Receipt from March 4: €126.50\n- Receipt from March 11: €57.70\n- Invoice 2026-031: **€184.20**, VAT included\n\nI could read only the first 30 of the PDF’s 84 pages, so anything after page 30 isn’t checked.";
const TIGHTER_ANSWER =
  "Here's a tighter version that gets to your point in three sentences:\n\n> Hi, I'm Alex. I've spent six years shipping mobile apps, from a Lisbon agency to leading a team at a health startup. Here's what took me far too long to learn: to ship fast, slow down at the start.\n\nI cut the thank-you and the team size: both are true, but they delay the hook.";
const PEAK_TURNS: readonly SeedTurn[] = [
  { role: "user", content: "Which countries does the Caucasus range cross?", sentWithWebSearch: true },
  { role: "assistant", content: "Russia, Georgia, Azerbaijan and Armenia, with the southern foothills reaching into Turkey and Iran." },
  { role: "user", content: "What’s the highest Alpine peak?", sentWithWebSearch: true },
  {
    role: "assistant",
    content: "**Mount Elbrus** in the Caucasus, at 5,642 m. If you only count the Alps, it’s **Mont Blanc** at about 4,806 m.",
    webSearchFailed: true,
  },
];
const LONG_NOTE =
  "Help me rewrite this note to the team so it sounds warmer but stays clear. Here it is: starting Monday the weekly sync moves from Tuesday to Thursday at 10:00, because half of us are on calls with the Lisbon office on Tuesdays. The agenda doc stays the same, so please add your updates by Wednesday evening. If the new slot doesn’t work for you, tell me this week and we’ll find another one. Keep it under 120 words.";

export const previews: Record<string, () => React.ReactElement> = {
  "Home · empty": () => <HomeScene />,
  "Home · evening": () => <HomeScene greeting="Good evening, Alex" />,
  "Home · keyboard": () => <HomeScene isFocused />,
  "Home · typing": () => <HomeScene isFocused text="Plan a slow weekend in Turin for two: one great dinner, a museum that isn’t the Egyptian one, and a Sunday walk." />,
  "Home · typing long": () => <HomeScene isFocused text={LONG_NOTE} />,
  "Home · attach panel": () => <HomeScene isPanelOpen isThinkingOn />,
  "Home · search off": () => <HomeScene isSearchOn={false} />,
  "Home · attachments": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Does the budget cover these receipts?"
          attachments={[
            photo("1", "lake.jpg", a.lake),
            photo("2", "receipt.jpg", a.receipt, { status: "preparing", progress: 0.64 }),
            file("3", "Budget 2026.pdf", 1_258_291),
          ]}
        />
      )}
    />
  ),
  "Home · attachment invalid": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          model={{ name: "gpt-oss:120b", isOnDevice: false }}
          text="What do these slides say about Q3?"
          attachments={[
            photo("1", "whiteboard.jpg", a.whiteboard, { status: "invalid", invalidReason: "vision_required" }),
            file("2", "Q3 review.pdf", 39_845_888, { status: "invalid", invalidReason: "too_large" }),
          ]}
        />
      )}
    />
  ),
  "Home · attachments too large": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Does the survey match these two photos?"
          isTotalTooLarge
          attachments={[
            photo("1", "lake.jpg", a.lake, { sizeBytes: 4_800_000 }),
            photo("2", "espresso.jpg", a.espresso, { sizeBytes: 5_100_000 }),
            file("3", "Site survey.pdf", 13_002_342),
          ]}
        />
      )}
    />
  ),
  "Home · unsupported file": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Is there room for a desk by the window?"
          attachments={[
            photo("1", "living room.jpg", a.livingRoom),
            file("2", "Floor plan.dwg", 2_516_582, { mimeType: "application/octet-stream", status: "invalid", invalidReason: "unsupported_type" }),
          ]}
        />
      )}
    />
  ),
  "Home · attach limits": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          model={{ name: "ministral-3:14b", isOnDevice: false }}
          text="Which of these receipts are over €50?"
          hasThinking={false}
          isPanelOpen
          isPanelFull
          isPanelThinkingAvailable={false}
          attachments={[
            photo("1", "1", a.receipt),
            photo("2", "2", a.receipt),
            photo("3", "3", a.espresso),
            photo("4", "4", a.receipt),
            photo("5", "5", a.lake),
            photo("6", "6", a.receipt),
            photo("7", "7", a.espresso),
            photo("8", "8", a.lake),
          ]}
        />
      )}
    />
  ),
  "Home · drop image": () => <HomeScene isDropTarget overlay={<DraggedPhoto />} />,
  "Home · photo viewer": () => (
    <WithArt render={(a) => <PhotoViewer isOpen uri={a.lake} filename="lake.jpg" stamp="Today, 9:41 AM" onClose={noop} />} />
  ),
  "Home · local model": () => <HomeScene model={{ name: "qwen3.5:0.8b", isOnDevice: true }} />,
  "Home · no model": () => <HomeScene model={null} />,
  "Conversation · attachments sent": () => (
    <WithArt
      render={(a) => (
        <SeededChat
          name="attachments-sent"
          isThinkingOn
          turns={[
            { role: "user", content: "Are both receipts in these invoices?", sentWithWebSearch: true, sentWithThink: true },
            { role: "assistant", content: RECEIPTS_ANSWER, thinkingSeconds: 5 },
          ]}
          attachments={(): ReadonlyMap<MessageId, DbAttachment[]> =>
            new Map([
              [
                asMessageId(1),
                [
                  dbFile(1, 1, "receipt-1.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(2, 1, "receipt-2.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(3, 1, "invoices-2026-q1.pdf", "application/pdf", 4_000_000, null, JSON.stringify({ pageCount: 84, pages: [{ page: 1, text: "x", isFromOcr: true }] })),
                ],
              ],
            ])
          }
        />
      )}
    />
  ),
  "Conversation · long message": () => (
    <SeededChat
      name="long-message"
      isThinkingOn
      turns={[
        { role: "user", content: LONG_TEXT, sentWithWebSearch: true, sentWithThink: true },
        { role: "assistant", content: TIGHTER_ANSWER, thinkingSeconds: 9 },
      ]}
    />
  ),
  "Conversation · editing": () => <SeededChat name="editing" turns={PEAK_TURNS} edit={{ messageId: 3, text: "What’s the highest peak in the Alps alone?" }} />,
  "Conversation · send edit of older message": () => (
    <SeededChat
      name="send-edit"
      turns={PEAK_TURNS}
      edit={{ messageId: 1, text: "Which countries does the Caucasus cross, and which has the most of it?" }}
      overlay={(isOpen) => <LaterTurnsSheet isOpen={isOpen} copy={laterTurnsCopy("edit")} onDeleteLater={noop} onBranch={noop} onCancel={noop} />}
    />
  ),
};
