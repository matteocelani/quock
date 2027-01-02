import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageExtrasRepository } from "@/lib/db/messageExtrasRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";

let mockChats = 0;
jest.mock("expo-crypto", () => ({ randomUUID: (): string => `chat-${(mockChats += 1)}` }));

describe("clearAllDevice", () => {
  let folder: string;
  const isOnDisk = (words: string): boolean =>
    readdirSync(folder).some((name) => readFileSync(join(folder, name)).includes(words));

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "quock-db-"));
  });
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("leaves no word of a chat in the database or its write-ahead log", async () => {
    const db = await openTestDb(join(folder, "test.db"));
    await db.execAsync("PRAGMA journal_mode = WAL;");
    const chats = new ChatRepository(db, () => "user-1");
    await chats.create("Three days in Kyoto");
    expect(isOnDisk("Three days in Kyoto")).toBe(true);
    await chats.clearAllDevice();
    expect(isOnDisk("Three days in Kyoto")).toBe(false);
  });
});

describe("fork", () => {
  it("keeps a reply's sources and the times of its steps", async () => {
    const db = await openTestDb();
    const chats = new ChatRepository(db, () => "user-1");
    const extras = new MessageExtrasRepository(db);
    const { id: chatId } = await chats.create("Peaks");
    const { id } = await new MessageRepository(db).append({
      chatId, role: "assistant", content: "Two peaks.", thinking: null, model: null, thinkingTimeStart: null, thinkingTimeEnd: null,
    });
    await extras.addSources(id, [{ title: "Peaks", url: "https://example.com/1" }]);
    await extras.setStepStarts(id, [1, 4]);
    const branch = await chats.fork(chatId, id, "Branch");
    const copied = [...(await extras.listByChat(branch)).values()];
    expect(copied).toEqual([(await extras.listByChat(chatId)).get(id)]);
    expect(copied[0]?.sources).toHaveLength(1);
  });
});
