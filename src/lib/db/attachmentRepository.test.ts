import type { SQLiteDatabase } from "expo-sqlite";
import { AttachmentRepository, groupByMessageId } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { CURRENT_VERSION, migrate, MIGRATIONS } from "@/lib/db/schema";
import { openTestDb } from "@/lib/db/testSqlite";
import type { DbAttachment } from "@/lib/db/types";
import {
  asAttachmentId,
  asMessageId,
  type AttachmentId,
  type ChatId,
  type MessageId,
} from "@/lib/types/ids";

function att(id: number, messageId: number): DbAttachment {
  return {
    id: asAttachmentId(id),
    messageId: asMessageId(messageId),
    filename: `f${id}.jpg`,
    mimeType: "image/jpeg",
    data: new Uint8Array([id]),
    uri: null,
    sizeBytes: 1,
    textContent: null,
    derivedFrom: null,
    isTextTrimmed: false,
  };
}

describe("groupByMessageId", () => {
  it("keeps every attachment of a message together, in the order given", () => {
    const grouped = groupByMessageId([att(1, 10), att(2, 20), att(3, 10)]);
    expect([...grouped.keys()]).toEqual([asMessageId(10), asMessageId(20)]);
    expect(grouped.get(asMessageId(10))?.map((a) => a.id)).toEqual([
      asAttachmentId(1),
      asAttachmentId(3),
    ]);
  });

  // The loop this replaced only created an entry when a message had attachments, and callers read a miss as "none".
  it("creates no entry for a message that owns nothing", () => {
    const grouped = groupByMessageId([att(1, 10)]);
    expect(grouped.has(asMessageId(99))).toBe(false);
    expect(grouped.get(asMessageId(99))).toBeUndefined();
  });

  it("returns an empty map for no rows", () => {
    expect(groupByMessageId([]).size).toBe(0);
  });
});

describe("text trim (migration 41)", () => {
  let db: SQLiteDatabase;
  let chats: ChatRepository;
  let messages: MessageRepository;
  let attachments: AttachmentRepository;
  let chatId: ChatId;

  async function userTurn(): Promise<MessageId> {
    const row = await messages.append({
      chatId,
      role: "user",
      content: "What does leaving early cost?",
      thinking: null,
      model: null,
      thinkingTimeStart: null,
      thinkingTimeEnd: null,
    });
    return row.id;
  }

  async function addPdf(messageId: MessageId): Promise<AttachmentId> {
    const row = await attachments.add({
      messageId,
      filename: "lease-2026.pdf",
      mimeType: "application/pdf",
      data: new Uint8Array([1]),
      textContent: JSON.stringify({ pageCount: 1, pages: [{ page: 1, text: "Clause 9" }] }),
    });
    return row.id;
  }

  beforeEach(async () => {
    db = await openTestDb();
    chats = new ChatRepository(db, () => "u1");
    messages = new MessageRepository(db);
    attachments = new AttachmentRepository(db);
    chatId = (await chats.create("Lease")).id;
  });

  it("adds a nullable column, so rows written before it read as not trimmed", async () => {
    const messageId = await userTurn();
    // Back to the schema before 41, with a row written under it.
    await db.execAsync("ALTER TABLE attachments DROP COLUMN text_trimmed;");
    await db.execAsync("PRAGMA user_version = 40;");
    await db.runAsync(
      "INSERT INTO attachments (message_id, filename, mime_type, data) VALUES (?, ?, ?, ?)",
      [messageId, "old.pdf", "application/pdf", new Uint8Array([1])],
    );
    await migrate(db);
    const columns = await db.getAllAsync<{ name: string; notnull: number; dflt_value: string | null }>(
      "PRAGMA table_info(attachments);",
    );
    expect(columns.find((c) => c.name === "text_trimmed")).toMatchObject({ notnull: 0, dflt_value: null });
    const [old] = await attachments.listByMessage(messageId);
    expect(old).toMatchObject({ filename: "old.pdf", isTextTrimmed: false });
    expect(await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version")).toEqual({
      user_version: CURRENT_VERSION,
    });
  });

  it("is additive: it neither drops nor deletes", () => {
    const added = MIGRATIONS.find((migration) => migration.id === 41);
    expect(added?.up).toContain("text_trimmed");
    expect(added?.up).not.toMatch(/\b(DROP|DELETE)\b/i);
  });

  it("marks only the rows it is given, and a fork keeps the mark", async () => {
    const messageId = await userTurn();
    const cut = await addPdf(messageId);
    const whole = await addPdf(messageId);
    expect((await attachments.listByMessage(messageId)).map((a) => a.isTextTrimmed)).toEqual([false, false]);
    await attachments.markTextTrimmed([cut]);
    await attachments.markTextTrimmed([]);
    const rows = await attachments.listByMessage(messageId);
    expect(rows.map((a) => [a.id, a.isTextTrimmed])).toEqual([
      [cut, true],
      [whole, false],
    ]);
    const ui = await attachments.listByChatForUi(chatId);
    expect(ui.get(messageId)?.map((a) => a.isTextTrimmed)).toEqual([true, false]);
    const forkId = await chats.fork(chatId, messageId, "Branch – Lease");
    const forked = await attachments.listByChatForWire(forkId, false);
    expect(forked.map((a) => a.isTextTrimmed)).toEqual([true, false]);
  });

  it("gives the screen only the bytes it draws from, and the wire all of them", async () => {
    const messageId = await userTurn();
    const add = (filename: string, mimeType: string, uri: string | null): Promise<unknown> =>
      attachments.add({ messageId, filename, mimeType, uri, data: new Uint8Array([1, 2, 3]) });
    await add("kyoto.jpg", "image/jpeg", "file:///kyoto.jpg");
    await add("old.jpg", "image/jpeg", null);
    await add("notes.txt", "text/plain", null);
    const ui = (await attachments.listByChatForUi(chatId)).get(messageId);
    expect(ui?.map((a) => [a.filename, a.data.byteLength, a.sizeBytes])).toEqual([
      ["kyoto.jpg", 0, 3],
      ["old.jpg", 3, 3],
      ["notes.txt", 0, 3],
    ]);
    const wire = await attachments.listByChatForWire(chatId, true);
    expect(wire.map((a) => a.data.byteLength)).toEqual([3, 3, 3]);
  });
});
