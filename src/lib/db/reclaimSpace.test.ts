import { reclaimSpace } from "@/lib/db/reclaimSpace";
import { openTestDb } from "@/lib/db/testSqlite";

// As expo-sqlite words it, with SQLite's own reason last.
const refusal = (reason: string): Error => new Error(`Calling the 'execAsync' function has failed\n→ Caused by: ${reason}`);

describe("reclaimSpace", () => {
  it.each([
    "cannot VACUUM - SQL statements in progress",
    "cannot VACUUM from within a transaction",
    "database is locked",
    "database table is locked: chats",
  ])("tries again while the database is in use: %s", async (reason) => {
    const db = await openTestDb();
    const exec = jest.spyOn(db, "execAsync").mockRejectedValueOnce(refusal(reason));
    await reclaimSpace(db);
    expect(exec).toHaveBeenCalledTimes(2);
    exec.mockRejectedValue(refusal(reason));
    await expect(reclaimSpace(db, 2)).rejects.toThrow(reason);
  });

  it.each(["database or disk is full", "disk I/O error", "database disk image is malformed"])("fails at once when waiting cannot help: %s", async (reason) => {
    const db = await openTestDb();
    const exec = jest.spyOn(db, "execAsync").mockRejectedValue(refusal(reason));
    await expect(reclaimSpace(db)).rejects.toThrow(reason);
    expect(exec).toHaveBeenCalledTimes(1);
  });
});
