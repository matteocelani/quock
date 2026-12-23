// Dev only: the branching frames of 20-conversation, on the real ChatHome fed from a seeded cache (no network, no DB writes).

import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { ChatHome } from "@/components/chat/ChatHome";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { seedChat } from "@/components/dev/previews/chatSeed";
import { ChatHeader } from "@/components/chat/ChatHeader";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbChat, DbMessage, DbMessageSource, MessageRole } from "@/lib/db/types";
import { useToast } from "@/lib/hooks/useToast";
import { asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import type { BranchParent } from "@/modules/chat/hooks/useGetBranchParent";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { laterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";

const NOW = 1_800_000_000_000;
const noop = (): void => undefined;
// Longer than a capture takes, so the toast is still on screen when the frame is compared.
const TOAST_HOLD_MS = 600_000;

interface TurnSpec {
  role: MessageRole;
  content: string;
  versionIndex?: number;
  versionCount?: number;
  hasWebSearchFailed?: boolean;
}

function chatOf(id: ChatId, parentChatId: ChatId | null): DbChat {
  return {
    id,
    title: "Preview",
    createdAt: NOW,
    updatedAt: NOW,
    syncedAt: null,
    model: "glm-5.3",
    thinkEnabled: false,
    webSearchEnabled: true,
    parentChatId,
    parentMessageId: parentChatId === null ? null : asMessageId(2),
  };
}

function messageOf(chatId: ChatId, id: number, spec: TurnSpec): DbMessage {
  const isUser = spec.role === "user";
  return {
    id: asMessageId(id),
    chatId,
    role: spec.role,
    content: spec.content,
    thinking: null,
    model: isUser ? null : "glm-5.3",
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: spec.hasWebSearchFailed ?? false,
    sentWithThink: false,
    sentWithWebSearch: isUser,
    // The frames draw a search that ran, so the user row carries the mark the app reads for one.
    hasReadWeb: isUser,
    versionIndex: spec.versionIndex ?? 0,
    versionCount: spec.versionCount ?? 1,
  };
}

interface SeededChatProps {
  chatId: ChatId;
  turns: readonly TurnSpec[];
  parent?: BranchParent;
  // Source chips under a reply, by its position in the turns (1-based, as the message ids are).
  sources?: ReadonlyMap<number, readonly DbMessageSource[]>;
  children?: React.ReactNode;
}

// The cache is seeded before the first render so the real screen never reads the database.
function SeededChat({ chatId, turns, parent, sources, children }: SeededChatProps): React.ReactElement {
  const queryClient = useQueryClient();
  useState(() => {
    const data: UseChatData = {
      chat: chatOf(chatId, parent?.id ?? null),
      messages: turns.map((spec, i) => messageOf(chatId, i + 1, spec)),
      attachmentsByMessage: new Map(),
    };
    const extras = new Map<MessageId, MessageExtras>(
      [...(sources ?? new Map<number, readonly DbMessageSource[]>())].map(([id, list]) => [
        asMessageId(id),
        { sources: [...list], memoryChanges: [], errorResetAt: null, stepStarts: [] },
      ]),
    );
    seedChat(queryClient, { chatId, data, extras, model: "glm-5.3", ...(parent !== undefined ? { parent } : {}) });
    return null;
  });
  return (
    <>
      <ChatHome chatId={chatId} shouldOpenAtStart />
      <ChatHeader chatId={chatId} onNewChat={noop} />
      {children}
    </>
  );
}

const KYOTO_SOURCES: readonly DbMessageSource[] = [
  { title: "Sakura flowering forecast 2027", url: "https://jma.go.jp/sakura" },
  { title: "Kyoto cherry blossom forecast", url: "https://japan-guide.com/kyoto" },
  { title: "Hanami in Kyoto: where and when", url: "https://kyoto.travel/hanami" },
  { title: "Cherry blossom front, week 12", url: "https://weathernews.jp/sakura" },
  { title: "The best hanami spots in Kyoto", url: "https://timeout.com/kyoto" },
];
const TOKYO_SOURCES: readonly DbMessageSource[] = [
  { title: "Sakura flowering forecast 2027", url: "https://jma.go.jp/sakura" },
  { title: "Cherry blossoms in Tokyo", url: "https://gotokyo.org/sakura" },
];

const BAKERY_USER = "Suggest a name for my bakery in Porto";
const KYOTO_USER = "When do the cherry blossoms peak in Kyoto?";
const KYOTO_ANSWER =
  "Usually **late March to early April**. This year’s forecast puts full bloom between March 28 and April 6.\n\nShady spots like the Philosopher’s Path and Maruyama Park tend to peak a few days later than the city center, so they’re a good bet if you arrive late.";

function BranchToast(): null {
  const toast = useToast();
  useEffect(() => {
    toast({
      title: "Branch ready",
      description: "Branch – Cherry blossoms in Kyoto",
      tone: "success",
      action: { label: "Open Original", onPress: (): void => undefined },
      duration: TOAST_HOLD_MS,
    });
  }, [toast]);
  return null;
}

function EditingOlderMessage(): null {
  const startEdit = useEditMessageStore((s) => s.startEdit);
  const stopEdit = useEditMessageStore((s) => s.stopEdit);
  useEffect(() => {
    startEdit({
      chatId: asChatId("preview-edit-older"),
      messageId: asMessageId(1),
      content:
        "Which countries does the Caucasus cross, and which has the most of it?",
    });
    return stopEdit;
  }, [startEdit, stopEdit]);
  return null;
}

export const previews: Record<string, () => React.ReactElement> = {
  "Conversation · retried": () => (
    <SeededChat
      chatId={asChatId("preview-retried")}
      turns={[
        { role: "user", content: BAKERY_USER },
        {
          role: "assistant",
          content:
            "**Forno da Ribeira**, “the oven by the river”. It places you by the Douro, sounds warm in Portuguese and reads easily for visitors.\n\nIf you’d like something shorter for the sign, **Ribeira** on its own works too.",
          versionIndex: 1,
          versionCount: 2,
        },
      ]}
    />
  ),
  "Conversation · retry older reply": () => (
    <SeededChat
      chatId={asChatId("preview-retry-older")}
      turns={[
        { role: "user", content: BAKERY_USER },
        {
          role: "assistant",
          content:
            "**Massa Mãe**, Portuguese for sourdough starter. It’s warm, easy to say, and tells people what you bake.",
        },
        { role: "user", content: "Something shorter, one word" },
        {
          role: "assistant",
          content:
            "**Fermento**. One word, it sounds good in English too, and it fits a sign above the door.",
        },
      ]}
    >
      <LaterTurnsSheet
        isOpen
        copy={laterTurnsCopy("retry")}
        onDeleteLater={noop}
        onBranch={noop}
        onCancel={noop}
      />
    </SeededChat>
  ),
  "Conversation · send edit of older message": () => (
    <SeededChat
      chatId={asChatId("preview-edit-older")}
      turns={[
        {
          role: "user",
          content: "Which countries does the Caucasus range cross?",
        },
        {
          role: "assistant",
          content:
            "Russia, Georgia, Azerbaijan and Armenia, with the southern foothills reaching into Turkey and Iran.",
        },
        { role: "user", content: "What’s the highest Alpine peak?" },
        {
          role: "assistant",
          content:
            "**Mount Elbrus** in the Caucasus, at 5,642 m. If you only count the Alps, it’s **Mont Blanc** at about 4,806 m.",
          hasWebSearchFailed: true,
        },
      ]}
    >
      <EditingOlderMessage />
      <LaterTurnsSheet
        isOpen
        copy={laterTurnsCopy("edit")}
        onDeleteLater={noop}
        onBranch={noop}
        onCancel={noop}
      />
    </SeededChat>
  ),
  "Conversation · branch": () => (
    <SeededChat
      chatId={asChatId("preview-branch")}
      sources={new Map([[2, KYOTO_SOURCES]])}
      turns={[
        { role: "user", content: KYOTO_USER },
        { role: "assistant", content: KYOTO_ANSWER },
      ]}
    >
      <BranchToast />
    </SeededChat>
  ),
  "Conversation · branched chat": () => (
    <SeededChat
      chatId={asChatId("preview-branched")}
      parent={{ id: asChatId("preview-parent"), title: "Cherry blossoms in Kyoto" }}
      sources={new Map([
        [2, KYOTO_SOURCES],
        [4, TOKYO_SOURCES],
      ])}
      turns={[
        { role: "user", content: KYOTO_USER },
        { role: "assistant", content: KYOTO_ANSWER },
        { role: "user", content: "What about Tokyo instead?" },
        {
          role: "assistant",
          content:
            "Tokyo usually blooms a few days **earlier**, around March 24 to April 2 this year. Shinjuku Gyoen and the Meguro River are the classic spots.",
        },
      ]}
    />
  ),
};
