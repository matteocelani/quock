// What a message is sent behind: the notes about the user and the chat's earlier turns. Shared by the send and by what
// a model on the device reads ahead of it, so the two match.

import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { MemoryRepository } from "@/lib/db/memoryRepository";
import type { MessageRepository } from "@/lib/db/messageRepository";
import type { DbMemoryFact } from "@/lib/db/types";
import type { OnDeviceTurn } from "@/lib/onDevice/onDeviceLLM";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import { toOnDeviceTurns } from "@/modules/chat/api/onDeviceChat";
import { hasUntrustedHistory } from "@/modules/chat/lib/memoryGate";
import { withMemoryMessage } from "@/modules/chat/lib/memoryPrompt";
import {
  toWireHistory,
  type WireHistory,
} from "@/modules/chat/lib/sendHelpers";

export interface HistoryStore {
  messages: Pick<MessageRepository, "listByChat">;
  attachments: Pick<AttachmentRepository, "listByChatForWire">;
}

export interface ReplayedHistory {
  messages: WireChatMessage[];
  hasUntrustedContext: boolean;
}

// `except` is the empty reply a send has already put in the chat for itself.
export async function readWireHistory(
  store: HistoryStore,
  chatId: ChatId,
  hasVision: boolean,
  except?: MessageId,
): Promise<WireHistory & ReplayedHistory & { isLastInterrupted: boolean }> {
  const rows = await store.messages.listByChat(chatId);
  const attachmentRows = await store.attachments.listByChatForWire(
    chatId,
    hasVision,
  );
  const history = rows.filter((m) => m.id !== except);
  return {
    ...toWireHistory(history, attachmentRows, hasVision),
    // Any replayed document, image or web-derived answer is text the user did not type, so memory stays read-only.
    hasUntrustedContext: hasUntrustedHistory(history, attachmentRows.length),
    isLastInterrupted: history.at(-1)?.status === "interrupted",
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
  const history = await readWireHistory(store, chatId, options.hasVision);
  // Read as a finished turn, a cut reply would replace the snapshot a Continue from its last word needs. Whether one is
  // still kept is not known here, so after a relaunch too such a chat is read only at the send.
  if (history.isLastInterrupted) return [];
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
