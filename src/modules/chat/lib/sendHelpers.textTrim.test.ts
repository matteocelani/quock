// The path the "Trimmed" tag rides: the allocator decides the cut while the wire is built from the stored rows, the
// send records it on the row, and the sent tile reads it back from the cache and from a cold reload alike.

import { QueryClient } from "@tanstack/react-query";
import type { SQLiteDatabase } from "expo-sqlite";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { serializePdfText } from "@/modules/chat/lib/attachmentText";
import { recordTextTrim, toWireHistory } from "@/modules/chat/lib/sendHelpers";
import { DOCUMENT_TEXT_MAX_CHARS } from "@/modules/chat/constants";

let db: SQLiteDatabase;
let chats: ChatRepository;
let messages: MessageRepository;
let attachments: AttachmentRepository;
let chatId: ChatId;

async function userTurn(content: string): Promise<MessageId> {
  const row = await messages.append({
    chatId,
    role: "user",
    content,
    thinking: null,
    model: null,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
  });
  return row.id;
}

function pdfText(chars: number): string {
  return serializePdfText({ pageCount: 1, pages: [{ page: 1, text: "x".repeat(chars) }] });
}

beforeEach(async () => {
  db = await openTestDb();
  chats = new ChatRepository(db, () => "u1");
  messages = new MessageRepository(db);
  attachments = new AttachmentRepository(db);
  chatId = (await chats.create("Lease")).id;
});

it("stores the cut the allocator made, on that attachment only", async () => {
  const messageId = await userTurn("What does leaving early cost?");
  const lease = await attachments.add({
    messageId,
    filename: "lease-2026.pdf",
    mimeType: "application/pdf",
    data: new Uint8Array([1]),
    textContent: pdfText(DOCUMENT_TEXT_MAX_CHARS + 1),
  });
  const notes = await attachments.add({
    messageId,
    filename: "notes.pdf",
    mimeType: "application/pdf",
    data: new Uint8Array([1]),
    textContent: pdfText(10),
  });
  // The default collection timer outlives the test and keeps Jest from exiting.
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const chat = await chats.get(chatId);
  if (chat === null) throw new Error("chat missing");
  queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), {
    chat,
    messages: await messages.listByChat(chatId),
    attachmentsByMessage: await attachments.listByChatForUi(chatId),
  });

  const wire = toWireHistory(
    await messages.listByChat(chatId),
    await attachments.listByChatForWire(chatId, false),
  );
  expect(wire.isTruncated).toBe(true);
  expect(wire.trimmedAttachmentIds).toEqual([lease.id]);

  await recordTextTrim(attachments, queryClient, chatId, wire.trimmedAttachmentIds);
  const cached = queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId));
  expect(cached?.attachmentsByMessage.get(messageId)?.map((a) => [a.id, a.isTextTrimmed])).toEqual([
    [lease.id, true],
    [notes.id, false],
  ]);
  const reloaded = await attachments.listByChatForUi(chatId);
  expect(reloaded.get(messageId)?.map((a) => [a.id, a.isTextTrimmed])).toEqual([
    [lease.id, true],
    [notes.id, false],
  ]);
});

it("records nothing when every document went whole", async () => {
  const messageId = await userTurn("Summarise it.");
  await attachments.add({
    messageId,
    filename: "short.pdf",
    mimeType: "application/pdf",
    data: new Uint8Array([1]),
    textContent: pdfText(10),
  });
  const wire = toWireHistory(
    await messages.listByChat(chatId),
    await attachments.listByChatForWire(chatId, false),
  );
  expect(wire.trimmedAttachmentIds).toEqual([]);
  const markTextTrimmed = jest.fn();
  await recordTextTrim({ markTextTrimmed }, new QueryClient(), chatId, wire.trimmedAttachmentIds);
  expect(markTextTrimmed).not.toHaveBeenCalled();
});

it("never fails the send when the row cannot be written", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const markTextTrimmed = jest.fn().mockRejectedValue(new Error("disk full"));
  const messageId = await userTurn("Hi");
  await expect(
    recordTextTrim({ markTextTrimmed }, new QueryClient(), chatId, [
      (await attachments.add({ messageId, filename: "a.pdf", mimeType: "application/pdf", data: new Uint8Array([1]) })).id,
    ]),
  ).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});
