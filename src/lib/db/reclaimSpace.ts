// Gives the pages of deleted rows back to the system, so nothing of them can be read out of the file.

import type { SQLiteDatabase } from "expo-sqlite";
import { DB_RECLAIM_RETRY_MS, DB_RECLAIM_TRIES } from "@/lib/constants/magic-numbers";

// SQLite's words for a read or a transaction under way, here or on another connection.
const IN_USE = /cannot VACUUM|database (?:table |schema )?is locked/;

export async function reclaimSpace(db: SQLiteDatabase, triesLeft: number = DB_RECLAIM_TRIES): Promise<void> {
  try {
    // The rebuilt file sits in the write-ahead log, beside the old pages, until it is folded in and the log emptied.
    await db.execAsync("VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
  } catch (err) {
    // SQLite refuses while any read is under way, and the screens read again as soon as the chats are gone.
    if (triesLeft <= 1 || !IN_USE.test(String(err))) throw err;
    await new Promise((resolve) => setTimeout(resolve, DB_RECLAIM_RETRY_MS));
    await reclaimSpace(db, triesLeft - 1);
  }
}
