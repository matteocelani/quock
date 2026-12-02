// Dev only: the Home frames and the user-side Conversation frames, each rendering the production components with mock data.

import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AttachPanelView } from "@/components/chat/AttachSheet";
import { ComposerView } from "@/components/chat/ComposerView";
import { EmptyState } from "@/components/chat/EmptyState";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { UserMessage } from "@/components/chat/UserMessage";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import type { DbAttachment, DbMessage } from "@/lib/db/types";
import { asAttachmentId, asChatId, asMessageId } from "@/lib/types/ids";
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
  thread,
  overlay,
}: SceneConfig): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string>(text);
  const [isOpen, setIsOpen] = useState<boolean>(isPanelOpen);
  const [isSearch, setIsSearch] = useState<boolean>(isSearchOn);
  const [isThinking, setIsThinking] = useState<boolean>(isThinkingOn);
  const [composerHeight, setComposerHeight] = useState<number>(96);
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  const keyboardHeight = useKeyboardState((s) => s.height);
  const topInset = insets.top + componentLayout.floatingHeader.height;
  const bottomInset = isKeyboardVisible ? composerHeight + keyboardHeight : composerHeight;
  const isHeroHidden = isKeyboardVisible && windowRoom(topInset, bottomInset) < componentLayout.emptyState.compact.minHeight;
  const isLocal = model?.isOnDevice === true;
  return (
    <View className="flex-1 bg-background">
      {thread ?? (
        <View
          className={isKeyboardVisible ? "flex-1" : "flex-1 pb-25"}
          style={{ paddingTop: topInset, ...(isKeyboardVisible ? { paddingBottom: bottomInset } : null) }}
        >
          <EmptyState isCompact={isKeyboardVisible || isOpen || attachments.length > 0} isHidden={isHeroHidden} heroOverride={{ title: greeting, subtitle: "What can I help with?" }} />
        </View>
      )}
      <FloatingHeaderView
        modelName={model === null ? null : model.name}
        isOnDevice={isLocal}
        isNewChat={thread === undefined}
        isChatPending={false}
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
        isSendEnabled={draft.trim().length > 0 && model !== null && !isTotalTooLarge && !attachments.some((a) => a.status !== "ready")}
        onSend={noop}
        onSubmit={noop}
        isModelMissing={model === null}
        onPickModel={noop}
        shouldShowDisclaimer={thread === undefined}
        isDropTarget={isDropTarget}
        onHeightChange={setComposerHeight}
      />
      {overlay}
    </View>
  );
}

function windowRoom(top: number, bottom: number): number {
  // The preview has no window height of its own to hand; the hero needs more than its minimum whenever the keyboard leaves any room.
  return Math.max(0, 874 - top - bottom);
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

function WithArt({ render }: { render: (art: ReturnType<typeof useArt>) => React.ReactElement }): React.ReactElement {
  return render(useArt());
}

// A user turn drawn by the real UserMessage, from mock rows.
const CHAT = asChatId("preview-chat");
const message = (id: number, content: string, over: Partial<DbMessage> = {}): DbMessage => ({
  id: asMessageId(id),
  chatId: CHAT,
  role: "user",
  content,
  thinking: null,
  model: null,
  createdAt: Date.now() - 600_000,
  updatedAt: Date.now() - 600_000,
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
});

function Thread({ children }: { children: React.ReactNode }): React.ReactElement {
  const insets = useSafeAreaInsets();
  return <View className="flex-1 justify-end" style={{ paddingTop: insets.top + componentLayout.floatingHeader.height, paddingBottom: 130 }}>{children}</View>;
}

function EditingThread(): React.ReactElement {
  const start = useEditMessageStore((s) => s.startEdit);
  const stop = useEditMessageStore((s) => s.stopEdit);
  useEffect(() => {
    start({ chatId: CHAT, messageId: asMessageId(2), content: "What’s the highest peak in the Alps alone?" });
    return stop;
  }, [start, stop]);
  return (
    <Thread>
      <UserMessage message={message(1, "Which countries does the Caucasus range cross?", { sentWithWebSearch: true })} onEdit={noop} />
      <UserMessage message={message(2, "What’s the highest Alpine peak?", { sentWithWebSearch: true })} onEdit={noop} />
    </Thread>
  );
}

const LONG_TEXT =
  "Can you tighten the intro of my talk? Hi everyone, and thanks for having me. I'm Alex Morgan, and for the past six years I've been building mobile apps, first at a small agency in Lisbon, then at a health startup where I led a team of four engineers. Today I want to talk about something that took me far too long to learn: the fastest way to ship is often to slow down at the start.";
const LONG_NOTE =
  "Help me rewrite this note to the team so it sounds warmer but stays clear. Here it is: starting Monday the weekly sync moves from Tuesday to Thursday at 10:00, because half of us are on calls with the Lisbon office on Tuesdays. The agenda doc stays the same, so please add your updates by Wednesday evening. If the new slot doesn’t work for you, tell me this week and we’ll find another one. Keep it under 120 words.";

export const previews: Record<string, () => React.ReactElement> = {
  "Home · empty": () => <HomeScene />,
  "Home · evening": () => <HomeScene greeting="Good evening, Alex" />,
  "Home · keyboard": () => <HomeScene />,
  "Home · typing": () => <HomeScene text="Plan a slow weekend in Turin for two: one great dinner, a museum that isn’t the Egyptian one, and a Sunday walk." />,
  "Home · typing long": () => <HomeScene text={LONG_NOTE} />,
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
            file("3", "Budget 2026.pdf", 1_200_000),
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
            file("2", "Q3 review.pdf", 38_000_000, { status: "invalid", invalidReason: "too_large" }),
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
            file("3", "Site survey.pdf", 12_400_000),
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
            file("2", "Floor plan.dwg", 2_400_000, { mimeType: "application/octet-stream", status: "invalid", invalidReason: "unsupported_type" }),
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
  "Home · drop image": () => <HomeScene isDropTarget />,
  "Home · photo viewer": () => (
    <WithArt render={(a) => <PhotoViewer visible uri={a.lake} filename="lake.jpg" stamp="Today, 9:41 AM" onClose={noop} />} />
  ),
  "Home · local model": () => <HomeScene model={{ name: "qwen3.5:0.8b", isOnDevice: true }} />,
  "Home · no model": () => <HomeScene model={null} />,
  "Conversation · attachments sent": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          hasThinking
          isThinkingOn
          thread={
            <Thread>
              <UserMessage
                message={message(1, "Are both receipts in these invoices?", { sentWithWebSearch: true, sentWithThink: true })}
                attachments={[
                  dbFile(1, 1, "receipt-1.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(2, 1, "receipt-2.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(3, 1, "invoices-2026-q1.pdf", "application/pdf", 4_000_000, null, JSON.stringify({ pageCount: 84, pages: [{ page: 1, text: "x", isFromOcr: true }] })),
                ]}
                onEdit={noop}
              />
            </Thread>
          }
        />
      )}
    />
  ),
  "Conversation · long message": () => (
    <HomeScene
      isThinkingOn
      thread={
        <Thread>
          <UserMessage message={message(1, LONG_TEXT, { sentWithWebSearch: true, sentWithThink: true })} onEdit={noop} />
        </Thread>
      }
    />
  ),
  "Conversation · editing": () => <HomeScene isEditing text="What’s the highest peak in the Alps alone?" thread={<EditingThread />} />,
  "Conversation · send edit of older message": () => (
    <HomeScene
      isEditing
      text="Which countries does the Caucasus cross, and which has the most of it?"
      thread={<EditingThread />}
      overlay={<LaterTurnsSheet visible copy={laterTurnsCopy("edit")} onDeleteLater={noop} onBranch={noop} onCancel={noop} />}
    />
  ),
};
