// Dev only: the user-side Conversation frames of 20-conversation, on the real ChatHome under the real header, fed from
// a seeded cache (no network, no DB writes).

import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { ChatHome } from "@/components/chat/ChatHome";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { pin } from "@/components/dev/previews/chatSeed";
import { WithArt } from "@/components/dev/previews/home-art";
import { MS_PER_SECOND } from "@/lib/constants/magic-numbers";
import type { DbAttachment, DbChat, DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asAttachmentId, asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { laterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import type { CloudModel } from "@/modules/models/api/models";

const noop = (): void => undefined;

const CHAT = asChatId("preview-chat");
const MODEL = "glm-5.3";
const SEED_NOW = 1_800_000_000_000;
const MESSAGE_AGE_MS = 10 * 60 * MS_PER_SECOND;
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
const dbFile = (id: number, messageId: MessageId, filename: string, mimeType: string, sizeBytes: number, uri: string | null, textContent: string | null): DbAttachment => ({
  id: asAttachmentId(id),
  messageId,
  filename,
  mimeType,
  data: new Uint8Array(0),
  uri,
  sizeBytes,
  textContent,
  derivedFrom: null,
  isTextTrimmed: false,
});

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
  edit?: { messageId: MessageId; text: string };
  overlay?: (isOpen: boolean) => React.ReactNode;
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
    thinkingTimeEnd: thinkingStart === null ? null : thinkingStart + (turn.thinkingSeconds ?? 0) * MS_PER_SECOND,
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
    start({ chatId, messageId: editId, content: editText });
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

export const previews: Record<string, () => React.ReactElement> = {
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
                  dbFile(1, asMessageId(1), "receipt-1.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(2, asMessageId(1), "receipt-2.jpg", "image/jpeg", 900_000, a.receiptFill, null),
                  dbFile(3, asMessageId(1), "invoices-2026-q1.pdf", "application/pdf", 4_000_000, null, JSON.stringify({ pageCount: 84, pages: [{ page: 1, text: "x", isFromOcr: true }] })),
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
  "Conversation · editing": () => <SeededChat name="editing" turns={PEAK_TURNS} edit={{ messageId: asMessageId(3), text: "What’s the highest peak in the Alps alone?" }} />,
  "Conversation · send edit of older message": () => (
    <SeededChat
      name="send-edit"
      turns={PEAK_TURNS}
      edit={{ messageId: asMessageId(1), text: "Which countries does the Caucasus cross, and which has the most of it?" }}
      overlay={(isOpen) => <LaterTurnsSheet isOpen={isOpen} copy={laterTurnsCopy("edit")} onDeleteLater={noop} onBranch={noop} onCancel={noop} />}
    />
  ),
};
