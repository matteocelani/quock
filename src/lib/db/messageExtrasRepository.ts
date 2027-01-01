// Per-reply extras kept beside the message row: read sources, memory changes, the usage-limit reset time and step starts.

import type { SQLiteDatabase } from "expo-sqlite";
import {
  asFactId,
  asMemoryChangeId,
  asMessageId,
  type ChatId,
  type FactId,
  type MemoryChangeId,
  type MessageId,
} from "@/lib/types/ids";
import type {
  DbMemoryChange,
  DbMessageSource,
  MemoryChangeKind,
} from "@/lib/db/types";

// Everything the reply rows of one chat need, keyed by message id, read in one pass.
export interface MessageExtras {
  sources: DbMessageSource[];
  memoryChanges: DbMemoryChange[];
  errorResetAt: number | null;
  stepStarts: number[];
  // Only from a reply the Mac's Ollama wrote or refused.
  runDetail?: RunDetail;
}

export interface RunDetail {
  // For a model too large for the memory that is free.
  neededBytes?: number;
  availableBytes?: number;
  neededVersion?: string;
  // Earlier messages left out because the chat no longer fits the model's context.
  droppedMessages?: number;
}

export interface NewMemoryChange {
  kind: MemoryChangeKind;
  factId: FactId | null;
  content: string;
}

interface SourceRow {
  message_id: number;
  title: string;
  url: string;
}
interface ChangeRow {
  id: number;
  message_id: number;
  kind: string;
  fact_id: number | null;
  content: string;
  is_undone: number;
}
interface ExtraRow {
  message_id: number;
  error_reset_at: number | null;
  step_starts: string | null;
  run_detail: string | null;
}

function parseRunDetail(raw: string | null): RunDetail | undefined {
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as RunDetail;
  } catch (err) {
    console.warn("messageExtras: unreadable run detail", err);
    return undefined;
  }
}

function parseStepStarts(raw: string | null): number[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === "number")
      : [];
  } catch (err) {
    console.warn("messageExtras: unreadable step starts", err);
    return [];
  }
}

export class MessageExtrasRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async listByChat(chatId: ChatId): Promise<Map<MessageId, MessageExtras>> {
    const [sources, changes, extras] = await Promise.all([
      this.db.getAllAsync<SourceRow>(
        `SELECT s.message_id, s.title, s.url FROM message_sources s
         JOIN messages m ON m.id = s.message_id
         WHERE m.chat_id = ? ORDER BY s.message_id, s.position`,
        [chatId],
      ),
      this.db.getAllAsync<ChangeRow>(
        `SELECT c.id, c.message_id, c.kind, c.fact_id, c.content, c.is_undone
         FROM message_memory_changes c JOIN messages m ON m.id = c.message_id
         WHERE m.chat_id = ? ORDER BY c.id`,
        [chatId],
      ),
      this.db.getAllAsync<ExtraRow>(
        `SELECT e.message_id, e.error_reset_at, e.step_starts, e.run_detail FROM message_extras e
         JOIN messages m ON m.id = e.message_id WHERE m.chat_id = ?`,
        [chatId],
      ),
    ]);
    const byMessage = new Map<MessageId, MessageExtras>();
    const slot = (raw: number): MessageExtras => {
      const id = asMessageId(raw);
      const existing = byMessage.get(id);
      if (existing !== undefined) return existing;
      const created: MessageExtras = {
        sources: [],
        memoryChanges: [],
        errorResetAt: null,
        stepStarts: [],
      };
      byMessage.set(id, created);
      return created;
    };
    for (const row of sources) {
      slot(row.message_id).sources.push({ title: row.title, url: row.url });
    }
    for (const row of changes) {
      slot(row.message_id).memoryChanges.push({
        id: asMemoryChangeId(row.id),
        kind: row.kind as MemoryChangeKind,
        factId: row.fact_id === null ? null : asFactId(row.fact_id),
        content: row.content,
        isUndone: row.is_undone === 1,
      });
    }
    for (const row of extras) {
      const extra = slot(row.message_id);
      extra.errorResetAt = row.error_reset_at;
      extra.stepStarts = parseStepStarts(row.step_starts);
      const runDetail = parseRunDetail(row.run_detail);
      if (runDetail !== undefined) extra.runDetail = runDetail;
    }
    return byMessage;
  }

  // Pages arrive across tool rounds, and a continuation adds to its first half: new ones append in reading order.
  async addSources(
    messageId: MessageId,
    sources: readonly DbMessageSource[],
  ): Promise<void> {
    const rows = await this.db.getAllAsync<{ url: string }>(
      "SELECT url FROM message_sources WHERE message_id = ?",
      [messageId],
    );
    const seen = new Set(rows.map((row) => row.url));
    let position = rows.length;
    for (const source of sources) {
      if (seen.has(source.url)) continue;
      seen.add(source.url);
      await this.db.runAsync(
        "INSERT INTO message_sources (message_id, position, title, url) VALUES (?, ?, ?, ?)",
        [messageId, position, source.title, source.url],
      );
      position += 1;
    }
  }

  async addMemoryChange(
    messageId: MessageId,
    change: NewMemoryChange,
  ): Promise<void> {
    await this.db.runAsync(
      "INSERT INTO message_memory_changes (message_id, kind, fact_id, content) VALUES (?, ?, ?, ?)",
      [messageId, change.kind, change.factId, change.content],
    );
  }

  // After an Undo the line is hidden; a re-added fact has a new id, which a later Undo of the same line never needs.
  async markMemoryChangeUndone(id: MemoryChangeId): Promise<void> {
    await this.db.runAsync(
      "UPDATE message_memory_changes SET is_undone = 1 WHERE id = ?",
      [id],
    );
  }

  async setErrorResetAt(
    messageId: MessageId,
    resetAt: number | null,
  ): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO message_extras (message_id, error_reset_at) VALUES (?, ?)
       ON CONFLICT(message_id) DO UPDATE SET error_reset_at = excluded.error_reset_at`,
      [messageId, resetAt],
    );
  }

  async setStepStarts(
    messageId: MessageId,
    starts: readonly number[],
  ): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO message_extras (message_id, step_starts) VALUES (?, ?)
       ON CONFLICT(message_id) DO UPDATE SET step_starts = excluded.step_starts`,
      [messageId, JSON.stringify(starts)],
    );
  }

  async setRunDetail(messageId: MessageId, detail: RunDetail): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO message_extras (message_id, run_detail) VALUES (?, ?)
       ON CONFLICT(message_id) DO UPDATE SET run_detail = excluded.run_detail`,
      [messageId, JSON.stringify(detail)],
    );
  }

  // A retry reuses the row, so everything the previous run left behind goes before the new one begins.
  async clear(messageId: MessageId): Promise<void> {
    await this.db.runAsync("DELETE FROM message_sources WHERE message_id = ?", [
      messageId,
    ]);
    await this.db.runAsync(
      "DELETE FROM message_memory_changes WHERE message_id = ?",
      [messageId],
    );
    await this.db.runAsync("DELETE FROM message_extras WHERE message_id = ?", [
      messageId,
    ]);
  }
}
