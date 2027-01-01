// Test-only: a real in-memory SQLite (Node's built-in) behind the slice of expo-sqlite's async API the repositories use.

import type { SQLiteDatabase } from "expo-sqlite";
import { migrate } from "@/lib/db/schema";

type Param = string | number | null | Uint8Array;

interface NodeStatement {
  all: (...params: Param[]) => unknown[];
  get: (...params: Param[]) => unknown;
  run: (...params: Param[]) => {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
}

interface NodeDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => NodeStatement;
}

interface NodeSqliteModule {
  DatabaseSync: new (path: string) => NodeDatabase;
}

// Node's module is loaded lazily so a bundler never resolves it: only jest ever calls this.
// A path opens a file instead, for what only shows on disk.
export async function openTestDb(path = ":memory:"): Promise<SQLiteDatabase> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as NodeSqliteModule;
  const node = new DatabaseSync(path);
  const adapter = {
    execAsync: async (sql: string): Promise<void> => {
      node.exec(sql);
    },
    runAsync: async (sql: string, params: Param[] = []) => {
      const result = node.prepare(sql).run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    getAllAsync: async (sql: string, params: Param[] = []) =>
      node.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, params: Param[] = []) =>
      node.prepare(sql).get(...params) ?? null,
    withTransactionAsync: async (task: () => Promise<void>): Promise<void> => {
      node.exec("BEGIN");
      try {
        await task();
        node.exec("COMMIT");
      } catch (err) {
        node.exec("ROLLBACK");
        throw err;
      }
    },
  };
  const db = adapter as unknown as SQLiteDatabase;
  node.exec("PRAGMA foreign_keys = ON;");
  await migrate(db);
  return db;
}
