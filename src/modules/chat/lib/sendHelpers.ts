// Shared turn-building steps for the send / regenerate / retry / editAndResend paths in `useSendMessage`, kept
// React-free and module-level so the four paths share one implementation each and can be unit-tested without the hook.

import type { QueryClient } from "@tanstack/react-query";
import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { ChatRepository } from "@/lib/db/chatRepository";
import type { MessageRepository } from "@/lib/db/messageRepository";
import type { DbAttachment, DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { AttachmentId, ChatId, MessageId } from "@/lib/types/ids";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { attachmentTextBlocks } from "@/modules/chat/lib/attachmentText";
import { encodeAttachmentBase64 } from "@/modules/chat/lib/attachmentBase64";
import { ATTACHMENT_REPLAY_MAX_BYTES } from "@/modules/chat/constants";
import {
  allocateBlocks,
  foldBlocks,
  type TextBlockInput,
} from "@/modules/chat/lib/documentText";

// Drops image attachments when the active model lacks vision so unsupported blobs never reach the DB write
// or the wire payload. Generic over Ui/Db attachment rows — both carry a `mimeType`.
export function gateVisionAttachments<T extends { mimeType?: string | null }>(
  rows: T[],
  hasVision: boolean,
): T[] {
  if (hasVision) return rows;
  return rows.filter((a) => a.mimeType?.startsWith("image/") !== true);
}

export interface WireHistory {
  messages: WireChatMessage[];
  // Set when the budget forced a document to be cut, so the caller can say so instead of shipping a silent gap.
  isTruncated: boolean;
  // The attachments that cut, for their lasting "Trimmed" tag.
  trimmedAttachmentIds: AttachmentId[];
}

// Named by count, not by file: the note stands for pictures the turn had and the model will not get.
function imageNote(count: number, text: string): TextBlockInput {
  return { filename: `${count} image${count > 1 ? "s" : ""}`, text };
}

// Maps persisted rows to the stateless `/api/chat` conversation, re-folding each user turn's documents from its rows.
// Folding only the turn being sent left a document invisible from the second question on.
export function toWireHistory(
  messages: readonly DbMessage[],
  attachmentRows: readonly DbAttachment[] = [],
  hasVision = false,
): WireHistory {
  const turns = messages.filter(
    (m) => m.role === "user" || m.role === "assistant",
  );
  const rowsOf = (m: DbMessage): DbAttachment[] =>
    m.role === "user" ? attachmentRows.filter((a) => a.messageId === m.id) : [];
  const groups = turns.map((m) => {
    const rows = rowsOf(m);
    // A rendered page points back at the document it came from, so a PDF knows whether its pages made it.
    return rows.flatMap((a) =>
      attachmentTextBlocks(
        a,
        rows.some((p) => p.derivedFrom === a.id),
      ),
    );
  });
  // Images ride each user turn, not only the last one: /api/chat is stateless, so a picture attached three questions ago
  // is gone from the model's view unless it is replayed. Newest first, since the byte budget bounds the whole payload.
  let imageBudget = ATTACHMENT_REPLAY_MAX_BYTES;
  const imagesPerTurn = new Array<string[]>(turns.length).fill([]);
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const images: string[] = [];
    let dropped = 0;
    let unseen = 0;
    for (const row of rowsOf(turns[i])) {
      if (row.mimeType?.startsWith("image/") !== true) continue;
      // A chat that moves to a text-only model keeps its pictures in the DB; the note is the only thing left to send. A
      // page rendered from a document is not one of them: its text rides this turn, so counting it would invent a loss.
      if (!hasVision) {
        if (row.derivedFrom === null) unseen += 1;
        continue;
      }
      if (row.data.byteLength > imageBudget) {
        dropped += 1;
        continue;
      }
      imageBudget -= row.data.byteLength;
      images.push(encodeAttachmentBase64(row.id, row.data));
    }
    // Said out loud for the same reason a cut document is: a turn asking about a picture the model cannot see is worse
    // than a turn that admits the picture is missing.
    const notes: TextBlockInput[] = [];
    if (dropped > 0) {
      notes.push(
        imageNote(
          dropped,
          "[... not sent: the image budget went to more recent messages ...]",
        ),
      );
    }
    if (unseen > 0) {
      notes.push(
        imageNote(unseen, "[... not sent: this model cannot read images ...]"),
      );
    }
    if (notes.length > 0) groups[i] = [...(groups[i] ?? []), ...notes];
    imagesPerTurn[i] = images;
  }
  const allocated = allocateBlocks(groups);
  return {
    messages: turns.map((m, i) => {
      const wire: WireChatMessage = {
        role: m.role as "user" | "assistant",
        content: foldBlocks(m.content, allocated.groups[i] ?? []),
      };
      const images = imagesPerTurn[i];
      return images.length > 0 ? { ...wire, images } : wire;
    }),
    isTruncated: allocated.isTruncated,
    trimmedAttachmentIds: allocated.trimmedAttachmentIds,
  };
}

// Measured on the 18-model cloud catalogue: a bare trailing assistant turn resumed on 1, this explicit ask produced new
// text on all 18, so continuation sends it after the partial instead of trusting each model's chat template.
export const CONTINUE_INSTRUCTION =
  "Continue exactly where you stopped, do not repeat anything.";

// Never persisted: the ask exists only on the wire, so the chat itself still reads as one answer being finished.
export function withContinueInstruction(
  history: readonly WireChatMessage[],
): WireChatMessage[] {
  return [...history, { role: "user", content: CONTINUE_INSTRUCTION }];
}

// Locates an assistant turn and its preceding user turn, validating both. Shared by regenerate + retry;
// `context` prefixes the thrown messages so a failure still says which path raised it.
export function locateAssistantTurn(
  dbMessages: DbMessage[],
  assistantMessageId: MessageId,
  context: string,
): { assistantIndex: number; priorUser: DbMessage } {
  const assistantIndex = dbMessages.findIndex(
    (m) => m.id === assistantMessageId && m.role === "assistant",
  );
  if (assistantIndex <= 0) {
    throw new Error(`${context}: assistant message not found`);
  }
  const priorUser = dbMessages[assistantIndex - 1];
  if (priorUser.role !== "user") {
    throw new Error(`${context}: no preceding user message`);
  }
  return { assistantIndex, priorUser };
}

// Rebuilds the cache's per-message attachment map after a tail drop: keep only entries whose message survives,
// then re-assert one turn's attachments from the DB (skipped when empty) so its chips survive a cold cache.
export function pruneAttachmentMap(
  existing: UseChatData | undefined,
  keptMessages: DbMessage[],
  reassert: { messageId: MessageId; rows: DbAttachment[] },
): Map<MessageId, DbAttachment[]> {
  const keptIds = new Set(keptMessages.map((m) => m.id));
  const pruned = new Map<MessageId, DbAttachment[]>(
    [...(existing?.attachmentsByMessage ?? [])].filter(([id]) =>
      keptIds.has(id),
    ),
  );
  if (reassert.rows.length > 0) {
    pruned.set(reassert.messageId, reassert.rows);
  }
  return pruned;
}

// Writes the optimistic per-chat cache for a turn: reuse the already-loaded chat metadata, or hydrate it from
// the DB row on a cold cache. One coherence point shared by send / regenerate / retry / editAndResend.
export async function patchChatCache(
  queryClient: QueryClient,
  chats: ChatRepository,
  chatId: ChatId,
  existing: UseChatData | undefined,
  updatedMessages: DbMessage[],
  attachmentsByMessage: Map<MessageId, DbAttachment[]>,
): Promise<void> {
  const chat = existing?.chat ?? (await chats.get(chatId));
  if (!chat) return;
  queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), {
    chat,
    messages: updatedMessages,
    attachmentsByMessage,
  });
}

// Shows a turn just written. A chat out of the cache is read whole first: an entry of only the new turn would pass for
// all of it, since useChat never refetches. If that read fails nothing is cached, and opening the chat reads SQLite.
export async function appendTurnToCache(
  queryClient: QueryClient,
  store: {
    chats: ChatRepository;
    messages: Pick<MessageRepository, "listByChat">;
    attachments: Pick<AttachmentRepository, "listByChatForUi">;
  },
  chatId: ChatId,
  turn: readonly DbMessage[],
  turnAttachments: ReadonlyMap<MessageId, DbAttachment[]>,
): Promise<void> {
  try {
    const existing = queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId));
    const known = existing?.messages ?? (await store.messages.listByChat(chatId));
    const knownAttachments = existing?.attachmentsByMessage ?? (await store.attachments.listByChatForUi(chatId));
    const turnIds = new Set(turn.map((m) => m.id));
    await patchChatCache(
      queryClient,
      store.chats,
      chatId,
      existing,
      [...known.filter((m) => !turnIds.has(m.id)), ...turn],
      new Map([...knownAttachments, ...turnAttachments]),
    );
  } catch (err) {
    console.warn("appendTurnToCache: could not show the turn", err);
  }
}

// Records the allocator's cut on each row and on the cached tiles, so the "Trimmed" tag lands with the toast and
// outlives it. The tag is cosmetic: a failed write is logged, never a failed send.
export async function recordTextTrim(
  attachments: Pick<AttachmentRepository, "markTextTrimmed">,
  queryClient: QueryClient,
  chatId: ChatId,
  ids: readonly AttachmentId[],
): Promise<void> {
  if (ids.length === 0) return;
  try {
    await attachments.markTextTrimmed(ids);
  } catch (err) {
    console.warn("recordTextTrim: could not store the trim", err);
    return;
  }
  const trimmed = new Set(ids);
  queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) => {
    if (prev === undefined) return prev;
    const byMessage = new Map(
      [...prev.attachmentsByMessage].map(([messageId, rows]) => [
        messageId,
        rows.some((a) => trimmed.has(a.id))
          ? rows.map((a) => (trimmed.has(a.id) ? { ...a, isTextTrimmed: true } : a))
          : rows,
      ]),
    );
    return { ...prev, attachmentsByMessage: byMessage };
  });
}

// Lock the chat to the model the conversation STARTS on. Until now an unpinned chat (chats.model NULL) tracks the live global default, so changing the default in Settings would retroactively switch this conversation's model. setModelIfUnset is a no-op once the chat already has a model (explicit pick or a prior send's lock); the cache patch makes useChatModel stop falling back to the live default within this session too.
export async function pinChatModel(
  chats: Pick<ChatRepository, "setModelIfUnset">,
  queryClient: QueryClient,
  chatId: ChatId,
  modelName: string,
): Promise<void> {
  await chats.setModelIfUnset(chatId, modelName);
  queryClient.setQueryData<string | null>(queryKeys.chatModel(chatId), (prev) => prev ?? modelName);
}

// After a turn mutation: float the chat to the top of the sidebar (touch its updatedAt) and refresh the list
// query so the new order/title shows without waiting for staleTime.
export async function bumpSidebar(
  chats: ChatRepository,
  queryClient: QueryClient,
  chatId: ChatId,
): Promise<void> {
  await chats.touchUpdated(chatId);
  void queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
}
