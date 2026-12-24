import type { SQLiteDatabase } from "expo-sqlite";
import { MemoryRepository } from "@/lib/db/memoryRepository";
import { asFactId } from "@/lib/types/ids";

interface Call {
  sql: string;
  params: unknown[];
}

// Records every statement and answers writes with a canned change count, so the test pins the account scoping and the
// parameter order that SQLite itself cannot be asked about from Jest.
function fakeDb(changes: number): { db: SQLiteDatabase; calls: Call[] } {
  const calls: Call[] = [];
  const db = {
    runAsync: jest.fn(async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      return { changes, lastInsertRowId: 0 };
    }),
  } as unknown as SQLiteDatabase;
  return { db, calls };
}

describe("MemoryRepository", () => {
  it("rewrites a fact only inside the signed-in account", async () => {
    const { db, calls } = fakeDb(1);
    const repo = new MemoryRepository(db, () => "u1");
    await expect(repo.update(asFactId(7), "Likes tea")).resolves.toBe(true);
    expect(calls[0]?.sql).toContain("WHERE id = ? AND user_id = ?");
    expect(calls[0]?.params).toEqual(["Likes tea", 7, "u1"]);
  });

  it("reports false when the fact is not this account's", async () => {
    const { db } = fakeDb(0);
    const repo = new MemoryRepository(db, () => "u1");
    await expect(repo.update(asFactId(7), "x")).resolves.toBe(false);
  });

  it("forgets every fact of the signed-in account and says how many", async () => {
    const { db, calls } = fakeDb(5);
    const repo = new MemoryRepository(db, () => "u2");
    await expect(repo.clear()).resolves.toBe(5);
    expect(calls[0]?.sql).toBe("DELETE FROM memory_facts WHERE user_id = ?");
    expect(calls[0]?.params).toEqual(["u2"]);
  });

  it("restores a fact under its old id for the current account", async () => {
    const { db, calls } = fakeDb(1);
    const repo = new MemoryRepository(db, () => "u1");
    await repo.restore({ id: asFactId(3), content: "Uses Figma", createdAt: 99 });
    expect(calls[0]?.sql).toContain("INSERT OR IGNORE");
    expect(calls[0]?.params).toEqual([3, "u1", "Uses Figma", 99]);
  });

  it("reads the account live, so a sign-in change needs no rebuild", async () => {
    const { db, calls } = fakeDb(1);
    let userId = "a";
    const repo = new MemoryRepository(db, () => userId);
    await repo.clear();
    userId = "b";
    await repo.clear();
    expect(calls.map((c) => c.params[0])).toEqual(["a", "b"]);
  });
});
