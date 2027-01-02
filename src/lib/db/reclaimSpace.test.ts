import { reclaimSpace } from "@/lib/db/reclaimSpace";
import { openTestDb } from "@/lib/db/testSqlite";

describe("reclaimSpace", () => {
  it("waits for a read under way, which SQLite will not rebuild the file beside, and gives up after a while", async () => {
    const db = await openTestDb();
    const refusal = new Error("cannot VACUUM - SQL statements in progress");
    const exec = jest.spyOn(db, "execAsync").mockRejectedValueOnce(refusal);
    await reclaimSpace(db);
    expect(exec).toHaveBeenCalledTimes(2);
    exec.mockRejectedValue(refusal);
    await expect(reclaimSpace(db, 2)).rejects.toThrow(refusal);
  });
});
