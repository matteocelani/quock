import type { SQLiteDatabase } from "expo-sqlite";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import { asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";

let db: SQLiteDatabase;
let chats: ChatRepository;
let messages: MessageRepository;
let chatId: ChatId;

const reply = (content: string) => ({
  chatId,
  role: "assistant" as const,
  content,
  thinking: null,
  model: "m1",
  thinkingTimeStart: null,
  thinkingTimeEnd: null,
});

async function appendUser(text: string): Promise<MessageId> {
  const row = await messages.append({ ...reply(text), role: "user" });
  return row.id;
}
async function appendReply(text: string): Promise<MessageId> {
  const row = await messages.append(reply(text));
  return row.id;
}
async function finishRetry(id: MessageId, text: string): Promise<void> {
  await messages.update(id, { content: text, status: "complete" });
}

beforeEach(async () => {
  db = await openTestDb();
  chats = new ChatRepository(db, () => "u1");
  messages = new MessageRepository(db);
  chatId = (await chats.create("Bakery")).id;
});

describe("restartAsVersion", () => {
  it("parks a landed reply and puts the new one last", async () => {
    await appendUser("name?");
    const id = await appendReply("Massa Mae");
    const restarted = await messages.restartAsVersion(id, "m2");
    expect(restarted).toMatchObject({
      content: "",
      status: "pending",
      model: "m2",
      versionIndex: 1,
      versionCount: 2,
    });
    await finishRetry(id, "Forno");
    const [, row] = await messages.listByChat(chatId);
    expect(row).toMatchObject({ content: "Forno", versionIndex: 1, versionCount: 2 });
  });

  it("resets an errored reply in place without adding a version", async () => {
    const id = await appendReply("");
    await messages.update(id, { status: "error", errorCode: "network" });
    const restarted = await messages.restartAsVersion(id, "m1");
    expect(restarted).toMatchObject({
      status: "pending",
      errorCode: null,
      versionIndex: 0,
      versionCount: 1,
    });
  });

  it("keeps every earlier answer across repeated retries", async () => {
    const id = await appendReply("one");
    await messages.restartAsVersion(id, "m1");
    await finishRetry(id, "two");
    await messages.restartAsVersion(id, "m1");
    await finishRetry(id, "three");
    const row = await messages.get(id);
    expect(row).toMatchObject({ content: "three", versionIndex: 2, versionCount: 3 });
  });

  it("forgets a web read from the answer it replaced", async () => {
    const id = await appendReply("searched");
    await messages.update(id, { hasReadWeb: true, webSearchFailed: true });
    const restarted = await messages.restartAsVersion(id, "m1");
    expect(restarted.hasReadWeb).toBe(false);
    expect(restarted.webSearchFailed).toBe(false);
  });
});

describe("selectVersion", () => {
  async function threeVersions(): Promise<MessageId> {
    const id = await appendReply("one");
    await messages.restartAsVersion(id, "m1");
    await finishRetry(id, "two");
    await messages.restartAsVersion(id, "m1");
    await finishRetry(id, "three");
    return id;
  }

  it("swaps the shown version into the row, so history reads it", async () => {
    const id = await threeVersions();
    const picked = await messages.selectVersion(id, 0);
    expect(picked).toMatchObject({ content: "one", versionIndex: 0, versionCount: 3 });
    expect((await messages.listByChat(chatId))[0].content).toBe("one");
  });

  it("can walk back and forth without losing a version", async () => {
    const id = await threeVersions();
    await messages.selectVersion(id, 0);
    await messages.selectVersion(id, 1);
    await messages.selectVersion(id, 2);
    const seen: string[] = [];
    for (const index of [0, 1, 2]) {
      const row = await messages.selectVersion(id, index);
      seen.push(row?.content ?? "?");
    }
    expect(seen).toEqual(["one", "two", "three"]);
  });

  it("carries the version's own fields with it", async () => {
    const id = await appendReply("first");
    await messages.update(id, { thinking: "thought", hasReadWeb: true });
    await messages.restartAsVersion(id, "m2");
    await finishRetry(id, "second");
    const first = await messages.selectVersion(id, 0);
    expect(first).toMatchObject({ thinking: "thought", hasReadWeb: true, model: "m1" });
    const second = await messages.selectVersion(id, 1);
    expect(second).toMatchObject({ thinking: null, hasReadWeb: false, model: "m2" });
  });

  it("a retry after paging back goes last and keeps the order", async () => {
    const id = await threeVersions();
    await messages.selectVersion(id, 0);
    const restarted = await messages.restartAsVersion(id, "m1");
    expect(restarted).toMatchObject({ versionIndex: 3, versionCount: 4 });
    await finishRetry(id, "four");
    const contents: string[] = [];
    for (const index of [0, 1, 2, 3]) {
      contents.push((await messages.selectVersion(id, index))?.content ?? "?");
    }
    expect(contents).toEqual(["one", "two", "three", "four"]);
  });

  it("does nothing out of range, on the shown version or mid-stream", async () => {
    const id = await threeVersions();
    expect((await messages.selectVersion(id, 2))?.content).toBe("three");
    expect((await messages.selectVersion(id, 9))?.content).toBe("three");
    await messages.update(id, { status: "streaming" });
    expect((await messages.selectVersion(id, 0))?.content).toBe("three");
  });

  it("drops parked versions with their message", async () => {
    const id = await threeVersions();
    await messages.deleteAfter(chatId, asMessageId(id - 1));
    const left = await db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM message_versions",
    );
    expect(left?.n).toBe(0);
  });
});

describe("fork records its parent and copies only the shown reply", () => {
  it("remembers the source chat and message", async () => {
    const userId = await appendUser("q");
    const replyId = await appendReply("a");
    await messages.restartAsVersion(replyId, "m1");
    await finishRetry(replyId, "b");
    const forkId = await chats.fork(chatId, replyId, "Branch – Bakery");
    const fork = await chats.get(forkId);
    expect(fork).toMatchObject({ parentChatId: chatId, parentMessageId: replyId });
    const copied = await messages.listByChat(forkId);
    expect(copied.map((m) => [m.content, m.versionCount])).toEqual([
      ["q", 1],
      ["b", 1],
    ]);
    expect(userId).toBeLessThan(replyId);
    expect((await chats.get(chatId))?.parentChatId).toBeNull();
  });

  it("lists the parent on the summary", async () => {
    const replyId = await appendReply("a");
    const forkId = await chats.fork(chatId, replyId, "Branch – Bakery");
    const summaries = await chats.list();
    expect(summaries.find((c) => c.id === forkId)?.parentChatId).toBe(chatId);
  });
});
