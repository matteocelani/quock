import type { SQLiteDatabase } from "expo-sqlite";
import { ChatModesRepository } from "@/lib/db/chatModesRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageExtrasRepository } from "@/lib/db/messageExtrasRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { MIGRATIONS } from "@/lib/db/schema";
import { openTestDb } from "@/lib/db/testSqlite";
import { type ChatId, type MessageId } from "@/lib/types/ids";

jest.mock("expo-crypto", () => {
  let n = 0;
  return { randomUUID: (): string => `chat-${n++}` };
});

describe("the Mac's columns (migration 42)", () => {
  let chats: ChatRepository;
  let modes: ChatModesRepository;
  let messages: MessageRepository;
  let extras: MessageExtrasRepository;
  let chatId: ChatId;

  async function reply(): Promise<MessageId> {
    const row = await messages.append({
      chatId,
      role: "assistant",
      content: "Hello",
      thinking: null,
      model: "qwen3:0.6b",
      thinkingTimeStart: null,
      thinkingTimeEnd: null,
    });
    return row.id;
  }

  beforeEach(async () => {
    const db: SQLiteDatabase = await openTestDb();
    chats = new ChatRepository(db, () => "user-1");
    modes = new ChatModesRepository(db);
    messages = new MessageRepository(db);
    extras = new MessageExtrasRepository(db);
    chatId = (await chats.create("A chat")).id;
  });

  it("only adds columns", () => {
    const added = MIGRATIONS.find((migration) => migration.id === 42);
    expect(added?.up).not.toMatch(/\b(DROP|DELETE|UPDATE)\b/i);
  });

  it("starts a chat on automatic, with search off for a model on this Mac and on for a cloud one", async () => {
    expect(await modes.get(chatId)).toEqual({ thinkLevel: null, isLocalSearchOn: false });
    expect((await chats.get(chatId))?.webSearchEnabled).toBe(true);
  });

  it.each([true, false, "xhigh", null])("gives the thinking level %p back as it was", async (level) => {
    await modes.setThinkLevel(chatId, level);
    expect((await modes.get(chatId)).thinkLevel).toBe(level);
  });

  it("keeps both choices in a branch", async () => {
    await modes.setThinkLevel(chatId, "high");
    await modes.setLocalSearch(chatId, true);
    const branch = await chats.fork(chatId, await reply(), "Branch");
    expect(await modes.get(branch)).toEqual({ thinkLevel: "high", isLocalSearchOn: true });
  });

  it("keeps a reply's sources and the times of its steps in a branch", async () => {
    const id = await reply();
    await extras.addSources(id, [{ title: "Peaks", url: "https://example.com/1" }]);
    await extras.setStepStarts(id, [1, 4]);
    const branch = await chats.fork(chatId, id, "Branch");
    const copied = [...(await extras.listByChat(branch)).values()];
    expect(copied).toEqual([(await extras.listByChat(chatId)).get(id)]);
    expect(copied[0]?.sources).toHaveLength(1);
  });

  it("keeps what a reply has to say beyond its code, until the reply is asked again", async () => {
    const id = await reply();
    await extras.setErrorResetAt(id, 5);
    await extras.setRunDetail(id, { neededBytes: 10, availableBytes: 4 });
    const read = (await extras.listByChat(chatId)).get(id);
    expect(read).toMatchObject({ errorResetAt: 5, runDetail: { neededBytes: 10, availableBytes: 4 } });
    await extras.clear(id);
    expect((await extras.listByChat(chatId)).get(id)).toBeUndefined();
  });
});
