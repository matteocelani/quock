// What a message is sent behind: the notes about the user and the chat's earlier turns. Shared by the send and by what
// a model on the device reads ahead of it, so the two match.

import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { MemoryRepository } from "@/lib/db/memoryRepository";
import type { MessageRepository } from "@/lib/db/messageRepository";
import type { DbMemoryFact, DbMessage } from "@/lib/db/types";
import type { OnDeviceTurn } from "@/lib/onDevice/onDeviceLLM";
import type { ChatId } from "@/lib/types/ids";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import { toOnDeviceTurns } from "@/modules/chat/api/onDeviceChat";
import { hasUntrustedHistory } from "@/modules/chat/lib/memoryGate";
import { withMemoryMessage } from "@/modules/chat/lib/memoryPrompt";
import {
  toWireHistory,
  type WireHistory,
} from "@/modules/chat/lib/sendHelpers";

interface HistoryStore {
  messages: Pick<MessageRepository, "listByChat">;
  attachments: Pick<AttachmentRepository, "listByChatForWire">;
}

export interface ReplayedHistory {
  messages: WireChatMessage[];
  hasUntrustedContext: boolean;
}

// Every way of asking replays its turns through here, so none can forget what closes the notes about the user.
export async function replayHistory(
  attachments: HistoryStore["attachments"],
  chatId: ChatId,
  turns: readonly DbMessage[],
  hasVision: boolean,
): Promise<WireHistory & ReplayedHistory> {
  const attachmentRows = await attachments.listByChatForWire(chatId, hasVision);
  return {
    ...toWireHistory(turns, attachmentRows, hasVision),
    // Any replayed document, image or web-derived answer is text the user did not type, so memory stays read-only.
    hasUntrustedContext: hasUntrustedHistory(turns, attachmentRows.length),
  };
}

export async function addMemory(
  history: ReplayedHistory,
  memory: Pick<MemoryRepository, "list">,
  isMemoryEnabled: boolean,
  hasConfirmedTools: boolean,
): Promise<{ messages: WireChatMessage[]; canEditMemory: boolean }> {
  if (!isMemoryEnabled) {
    return { messages: history.messages, canEditMemory: false };
  }
  let facts: DbMemoryFact[];
  try {
    facts = await memory.list();
  } catch (err) {
    // Memory is best-effort: an unreadable store sends the turn exactly as memory-off would, never fails it.
    console.warn("chatOpening: memory read failed", err);
    return { messages: history.messages, canEditMemory: false };
  }
  // Memory tools ride every send, so only a server-confirmed capability may carry them, and never into a chat whose
  // replayed attachments or web-derived answers could be steering the model.
  const canEditMemory = hasConfirmedTools && !history.hasUntrustedContext;
  return {
    messages: withMemoryMessage(history.messages, facts, canEditMemory),
    canEditMemory,
  };
}

export interface OpeningOptions {
  hasVision: boolean;
  isMemoryEnabled: boolean;
  hasConfirmedTools: boolean;
}

// The turns a model on the device can read before the next message of the chat is written.
export async function readOnDeviceOpening(
  store: HistoryStore & { memory: Pick<MemoryRepository, "list"> },
  chatId: ChatId,
  options: OpeningOptions,
): Promise<OnDeviceTurn[]> {
  const rows = await store.messages.listByChat(chatId);
  const history = await replayHistory(store.attachments, chatId, rows, options.hasVision);
  // Read as a finished turn, a cut reply would replace the snapshot a Continue from its last word needs. Whether one is
  // still kept is not known here, so after a relaunch too such a chat is read only at the send.
  if (rows.at(-1)?.status === "interrupted") return [];
  const { messages } = await addMemory(
    history,
    store.memory,
    options.isMemoryEnabled,
    options.hasConfirmedTools,
  );
  const turns = toOnDeviceTurns(messages);
  // A question still without its answer is about to be sent or retried, and neither goes on from this opening.
  return turns.at(-1)?.role === "user" ? [] : turns;
}
