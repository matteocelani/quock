// Message repository: append/update/delete operations on the `messages` table. All queries are parameterised.

import type { SQLiteDatabase } from "expo-sqlite";
import {
  asChatId,
  asMessageId,
  type ChatId,
  type MessageId,
} from "@/lib/types/ids";
import type {
  DbMessage,
  MessageErrorCode,
  MessageRole,
  MessageStatus,
} from "@/lib/db/types";

interface MessageRow {
  id: number;
  chat_id: string;
  role: string;
  content: string;
  thinking: string | null;
  model: string | null;
  created_at: number;
  updated_at: number;
  thinking_time_start: number | null;
  thinking_time_end: number | null;
  status: string;
  error_code: string | null;
  web_search_failed: number;
  sent_with_think: number;
  sent_with_web_search: number;
  read_web: number;
  version_index: number;
  version_count: number;
}

// The pager total rides on the list query so a thread needs no second read to know which replies have versions.
const MESSAGE_COLUMNS = `
  id, chat_id, role, content, thinking, model, created_at,
  updated_at, thinking_time_start, thinking_time_end,
  status, error_code, web_search_failed,
  sent_with_think, sent_with_web_search, read_web, version_index,
  (SELECT COUNT(*) FROM message_versions v WHERE v.message_id = messages.id) + 1 AS version_count`;

interface VersionSlot {
  id: number;
  ordinal: number;
}

interface ReplyState {
  version_index: number;
  status: string;
  content: string;
}

// The columns that make up one version of a reply: what swaps between the row and its parked copies.
interface VersionPayload {
  version_index: number;
  content: string;
  thinking: string | null;
  model: string | null;
  thinking_time_start: number | null;
  thinking_time_end: number | null;
  status: string;
  error_code: string | null;
  web_search_failed: number;
  read_web: number;
}
const VERSION_FIELDS =
  "content, thinking, model, thinking_time_start, thinking_time_end, status, error_code, web_search_failed, read_web";
const VERSION_ASSIGNMENTS = VERSION_FIELDS.split(", ")
  .map((column) => `${column} = ?`)
  .join(", ");

function versionValues(
  v: VersionPayload,
): (string | number | null)[] {
  return [
    v.content,
    v.thinking,
    v.model,
    v.thinking_time_start,
    v.thinking_time_end,
    v.status,
    v.error_code,
    v.web_search_failed,
    v.read_web,
  ];
}

function rowToMessage(row: MessageRow): DbMessage {
  return {
    id: asMessageId(row.id),
    chatId: asChatId(row.chat_id),
    role: row.role as MessageRole,
    content: row.content,
    thinking: row.thinking,
    model: row.model,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    thinkingTimeStart: row.thinking_time_start,
    thinkingTimeEnd: row.thinking_time_end,
    status: row.status as MessageStatus,
    errorCode: row.error_code as MessageErrorCode | null,
    webSearchFailed: row.web_search_failed === 1,
    sentWithThink: row.sent_with_think === 1,
    sentWithWebSearch: row.sent_with_web_search === 1,
    hasReadWeb: row.read_web === 1,
    versionIndex: row.version_index,
    versionCount: row.version_count,
  };
}
// Whitelist used by `update()` so nothing user-controlled ever reaches the raw SQL string.
const UPDATABLE_COLUMNS: Record<
  Exclude<keyof DbMessage, "id" | "chatId">,
  string
> = {
  role: "role",
  content: "content",
  thinking: "thinking",
  model: "model",
  createdAt: "created_at",
  updatedAt: "updated_at",
  thinkingTimeStart: "thinking_time_start",
  thinkingTimeEnd: "thinking_time_end",
  status: "status",
  errorCode: "error_code",
  webSearchFailed: "web_search_failed",
  sentWithThink: "sent_with_think",
  sentWithWebSearch: "sent_with_web_search",
  hasReadWeb: "read_web",
  versionIndex: "version_index",
  // Derived from `message_versions`, never written: the empty column makes update() skip it.
  versionCount: "",
};
// Append input lets callers omit lifecycle/derived columns; the repo defaults `status='complete'`, `errorCode=null`, and all the boolean flags to false.
export type MessageAppendInput = Omit<
  DbMessage,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "status"
  | "errorCode"
  | "webSearchFailed"
  | "sentWithThink"
  | "sentWithWebSearch"
  | "hasReadWeb"
  | "versionIndex"
  | "versionCount"
> &
  Partial<
    Pick<
      DbMessage,
      | "status"
      | "errorCode"
      | "webSearchFailed"
      | "sentWithThink"
      | "sentWithWebSearch"
      | "hasReadWeb"
    >
  >;

export class MessageRepository {
  constructor(private readonly db: SQLiteDatabase) {}
  async listByChat(chatId: ChatId): Promise<DbMessage[]> {
    const rows = await this.db.getAllAsync<MessageRow>(
      `
      SELECT ${MESSAGE_COLUMNS}
      FROM messages
      WHERE chat_id = ?
      ORDER BY created_at ASC, id ASC
      `,
      [chatId],
    );
    return rows.map(rowToMessage);
  }
  async append(input: MessageAppendInput): Promise<DbMessage> {
    const now = Date.now();
    const status: MessageStatus = input.status ?? "complete";
    const errorCode: MessageErrorCode | null = input.errorCode ?? null;
    const webSearchFailed: boolean = input.webSearchFailed ?? false;
    const sentWithThink: boolean = input.sentWithThink ?? false;
    const sentWithWebSearch: boolean = input.sentWithWebSearch ?? false;
    const hasReadWeb: boolean = input.hasReadWeb ?? false;
    const result = await this.db.runAsync(
      `
      INSERT INTO messages (
        chat_id, role, content, thinking, model,
        created_at, updated_at,
        thinking_time_start, thinking_time_end,
        status, error_code, web_search_failed,
        sent_with_think, sent_with_web_search, read_web
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        input.chatId,
        input.role,
        input.content,
        input.thinking,
        input.model,
        now,
        now,
        input.thinkingTimeStart,
        input.thinkingTimeEnd,
        status,
        errorCode,
        webSearchFailed ? 1 : 0,
        sentWithThink ? 1 : 0,
        sentWithWebSearch ? 1 : 0,
        hasReadWeb ? 1 : 0,
      ],
    );
    return {
      ...input,
      id: asMessageId(result.lastInsertRowId),
      createdAt: now,
      updatedAt: now,
      status,
      errorCode,
      webSearchFailed,
      sentWithThink,
      sentWithWebSearch,
      hasReadWeb,
      versionIndex: 0,
      versionCount: 1,
    };
  }
  async update(
    id: MessageId,
    patch: Partial<Omit<DbMessage, "id" | "chatId">>,
  ): Promise<void> {
    const assignments: string[] = [];
    const values: (string | number | null)[] = [];
    // TS limitation: Object.keys lacks key-narrowing.
    for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
      const column = UPDATABLE_COLUMNS[key];
      if (!column) {
        continue;
      }

      const value = patch[key];
      if (value === undefined) {
        continue;
      }
      assignments.push(`${column} = ?`);
      // SQLite has no boolean type; persist flags (e.g. webSearchFailed) as 0/1.
      values.push(typeof value === "boolean" ? (value ? 1 : 0) : value);
    }
    if (assignments.length === 0) {
      return;
    }
    // Always bump updated_at; an explicit value in the patch wins because it is appended first above.
    if (patch.updatedAt === undefined) {
      assignments.push("updated_at = ?");
      values.push(Date.now());
    }
    values.push(id);
    await this.db.runAsync(
      `UPDATE messages SET ${assignments.join(", ")} WHERE id = ?`,
      values,
    );
  }
  async get(id: MessageId): Promise<DbMessage | null> {
    const row = await this.db.getFirstAsync<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS} FROM messages WHERE id = ?`,
      [id],
    );
    return row ? rowToMessage(row) : null;
  }
  // Starts a new reply in the same row. A landed reply is parked as a version first, so retrying never loses an answer;
  // a failed or empty one is simply reset in place, as retry always did. Returns the row as it now stands.
  async restartAsVersion(
    id: MessageId,
    modelName: string,
  ): Promise<DbMessage> {
    await this.db.withTransactionAsync(async () => {
      const row = await this.db.getFirstAsync<ReplyState>(
        "SELECT version_index, status, content FROM messages WHERE id = ?",
        [id],
      );
      if (row === null) {
        throw new Error("MessageRepository.restartAsVersion: row not found");
      }
      let nextIndex = row.version_index;
      if (row.status === "complete" && row.content.length > 0) {
        await this.db.runAsync(
          `INSERT INTO message_versions (
             message_id, ordinal, content, thinking, model, thinking_time_start, thinking_time_end,
             status, error_code, web_search_failed, read_web, created_at
           ) SELECT id, version_index, content, thinking, model, thinking_time_start, thinking_time_end,
             status, error_code, web_search_failed, read_web, ?
           FROM messages WHERE id = ?`,
          [Date.now(), id],
        );
        const parked = await this.db.getFirstAsync<{ total: number }>(
          "SELECT COUNT(*) AS total FROM message_versions WHERE message_id = ?",
          [id],
        );
        // The new reply goes last: after N parked versions it is the (N+1)th, index N.
        nextIndex = parked?.total ?? nextIndex;
      }
      await this.db.runAsync(
        `UPDATE messages SET content = '', thinking = NULL, model = ?, thinking_time_start = NULL,
           thinking_time_end = NULL, status = 'pending', error_code = NULL, web_search_failed = 0,
           read_web = 0, version_index = ?, updated_at = ? WHERE id = ?`,
        [modelName, nextIndex, Date.now(), id],
      );
    });
    const restarted = await this.get(id);
    if (restarted === null) {
      throw new Error("MessageRepository.restartAsVersion: row vanished");
    }
    return restarted;
  }
  // Makes version `target` the one the row holds by swapping it with the current one, so the row (and everything that
  // reads it: history, copy, share) always agrees with the pager. Null when there is nothing to switch to.
  async selectVersion(
    id: MessageId,
    target: number,
  ): Promise<DbMessage | null> {
    await this.db.withTransactionAsync(async () => {
      const current = await this.db.getFirstAsync<VersionPayload>(
        `SELECT ${VERSION_FIELDS}, version_index FROM messages WHERE id = ?`,
        [id],
      );
      if (
        current === null ||
        current.version_index === target ||
        current.status === "pending" ||
        current.status === "streaming"
      ) {
        return;
      }
      const slot = await this.db.getFirstAsync<VersionPayload & VersionSlot>(
        `SELECT id, ordinal, ${VERSION_FIELDS} FROM message_versions WHERE message_id = ? AND ordinal = ?`,
        [id, target],
      );
      if (slot === null) return;
      await this.db.runAsync(
        `UPDATE message_versions SET ordinal = ?, ${VERSION_ASSIGNMENTS} WHERE id = ?`,
        [current.version_index, ...versionValues(current), slot.id],
      );
      await this.db.runAsync(
        `UPDATE messages SET version_index = ?, ${VERSION_ASSIGNMENTS} WHERE id = ?`,
        [target, ...versionValues(slot), id],
      );
    });
    return this.get(id);
  }
  async delete(id: MessageId): Promise<void> {
    await this.db.runAsync("DELETE FROM messages WHERE id = ?", [id]);
  }
  // Used by "regenerate from this message": removes every message in the chat with id strictly greater than `afterId`.
  async deleteAfter(chatId: ChatId, afterId: MessageId): Promise<void> {
    await this.db.runAsync(
      "DELETE FROM messages WHERE chat_id = ? AND id > ?",
      [chatId, afterId],
    );
  }
  // Boot reconciliation: the in-memory streaming store resets on launch, so any row still 'pending'/'streaming' is
  // orphaned by a mid-stream process death. Flip to 'interrupted' so the bubble offers Continue or Retry, not dots.
  async interruptOrphanedStreams(): Promise<number> {
    const result = await this.db.runAsync(
      "UPDATE messages SET status = 'interrupted', updated_at = ? WHERE status IN ('pending', 'streaming')",
      [Date.now()],
    );
    return result.changes;
  }
}
