import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatRepository } from "@/lib/db/chatRepository";
import { openTestDb } from "@/lib/db/testSqlite";

jest.mock("expo-crypto", () => ({ randomUUID: (): string => "chat-1" }));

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
