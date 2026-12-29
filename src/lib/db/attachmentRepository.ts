// Attachment repository: stores file blobs against a message.

import type { SQLiteDatabase } from "expo-sqlite";
import {
  asAttachmentId,
  asMessageId,
  type AttachmentId,
  type ChatId,
  type MessageId,
} from "@/lib/types/ids";
import type { DbAttachment } from "@/lib/db/types";

interface AttachmentRow {
  id: number;
  message_id: number;
  filename: string;
  mime_type: string | null;
  data: Uint8Array;
  uri: string | null;
  size_bytes: number;
  text_content: string | null;
  derived_from: number | null;
  text_trimmed: number | null;
}

function rowToAttachment(row: AttachmentRow): DbAttachment {
  return {
    id: asAttachmentId(row.id),
    messageId: asMessageId(row.message_id),
    filename: row.filename,
    mimeType: row.mime_type,
    data: row.data,
    uri: row.uri,
    sizeBytes: row.size_bytes,
    textContent: row.text_content,
    derivedFrom:
      row.derived_from === null ? null : asAttachmentId(row.derived_from),
    isTextTrimmed: row.text_trimmed === 1,
  };
}
// Add input lets callers omit `uri`, `sizeBytes` and `textContent`; sizeBytes defaults to `data.byteLength`. A trim is
// only known once the wire is built, so a new row is never trimmed (see `markTextTrimmed`).
export type AttachmentAddInput = Omit<
  DbAttachment,
  "id" | "uri" | "sizeBytes" | "textContent" | "derivedFrom" | "isTextTrimmed"
> &
  Partial<
    Pick<DbAttachment, "uri" | "sizeBytes" | "textContent" | "derivedFrom">
  >;

// Only messages that own something get an entry, so a caller can keep treating a miss as "no attachments".
export function groupByMessageId(
  attachments: readonly DbAttachment[],
): Map<MessageId, DbAttachment[]> {
  const byMessage = new Map<MessageId, DbAttachment[]>();
  for (const attachment of attachments) {
    const list = byMessage.get(attachment.messageId);
    if (list) list.push(attachment);
    else byMessage.set(attachment.messageId, [attachment]);
  }
  return byMessage;
}

export class AttachmentRepository {
  constructor(private readonly db: SQLiteDatabase) {}
  async listByMessage(messageId: MessageId): Promise<DbAttachment[]> {
    const rows = await this.db.getAllAsync<AttachmentRow>(
      `
      SELECT id, message_id, filename, mime_type, data, uri, size_bytes, text_content, derived_from, text_trimmed
      FROM attachments
      WHERE message_id = ?
      ORDER BY id ASC
      `,
      [messageId],
    );
    return rows.map(rowToAttachment);
  }
  // Every attachment of a chat the UI can show, in ONE query and already grouped: hydrating a chat message by message
  // put a round-trip on every turn. Derived rows are excluded because the only consumer filters them out anyway.
  // `data` is blanked unless the bubble draws from it (a photo saved without a file): these rows stay in the query cache.
  async listByChatForUi(
    chatId: ChatId,
  ): Promise<Map<MessageId, DbAttachment[]>> {
    const rows = await this.db.getAllAsync<AttachmentRow>(
      `
      SELECT a.id, a.message_id, a.filename, a.mime_type, a.uri, a.size_bytes, a.text_content, a.derived_from, a.text_trimmed,
             CASE WHEN a.uri IS NULL AND a.mime_type LIKE 'image/%' THEN a.data ELSE x'' END AS data
      FROM attachments a
      JOIN messages m ON m.id = a.message_id
      WHERE m.chat_id = ? AND m.role = 'user' AND a.derived_from IS NULL
      ORDER BY a.id ASC
      `,
      [chatId],
    );
    return groupByMessageId(rows.map(rowToAttachment));
  }
  // Every attachment of a chat in ONE query, for building the wire: a query per message would put a round-trip on every turn.
  // `data` is blanked for what the wire cannot use — a PDF (its text is stored) and, on a text-only model, every image — because reading blobs the caller then discards costs megabytes a turn. Not for the UI, which needs the real bytes.
  async listByChatForWire(
    chatId: ChatId,
    hasVision: boolean,
  ): Promise<DbAttachment[]> {
    const rows = await this.db.getAllAsync<AttachmentRow>(
      `
      SELECT a.id, a.message_id, a.filename, a.mime_type, a.uri, a.size_bytes, a.text_content, a.derived_from, a.text_trimmed,
             CASE
               WHEN a.text_content IS NOT NULL THEN x''
               WHEN ? = 0 AND a.mime_type LIKE 'image/%' THEN x''
               ELSE a.data
             END AS data
      FROM attachments a
      JOIN messages m ON m.id = a.message_id
      WHERE m.chat_id = ?
      ORDER BY a.id ASC
      `,
      [hasVision ? 1 : 0, chatId],
    );
    return rows.map(rowToAttachment);
  }
  // Where the files of one chat's attachments are, or of every account's when no chat is given. Reads no bytes.
  async listFiles(chatId?: ChatId): Promise<Pick<DbAttachment, "id" | "uri">[]> {
    const rows = await this.db.getAllAsync<Pick<AttachmentRow, "id" | "uri">>(
      `SELECT id, uri FROM attachments${chatId === undefined ? "" : " WHERE message_id IN (SELECT id FROM messages WHERE chat_id = ?)"}`,
      chatId === undefined ? [] : [chatId],
    );
    return rows.map(({ id, uri }) => ({ id: asAttachmentId(id), uri }));
  }
  // The bytes of one attachment, for a photo whose file is gone. Null when the row is gone too.
  async getData(id: AttachmentId): Promise<Uint8Array | null> {
    const row = await this.db.getFirstAsync<Pick<AttachmentRow, "data">>(
      "SELECT data FROM attachments WHERE id = ?",
      [id],
    );
    return row?.data ?? null;
  }
  async add(input: AttachmentAddInput): Promise<DbAttachment> {
    const uri = input.uri ?? null;
    const sizeBytes = input.sizeBytes ?? input.data.byteLength;
    const textContent = input.textContent ?? null;
    const derivedFrom = input.derivedFrom ?? null;
    const result = await this.db.runAsync(
      `
      INSERT INTO attachments (message_id, filename, mime_type, data, uri, size_bytes, text_content, derived_from)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        input.messageId,
        input.filename,
        input.mimeType,
        input.data,
        uri,
        sizeBytes,
        textContent,
        derivedFrom,
      ],
    );
    return {
      ...input,
      id: asAttachmentId(result.lastInsertRowId),
      uri,
      sizeBytes,
      textContent,
      derivedFrom,
      isTextTrimmed: false,
    };
  }
  // The OCR of a scan lands after the row exists (it needs the rendered pages), so its text is written back here
  // rather than at insert time; every later turn then replays it like any other extracted text.
  async setTextContent(id: AttachmentId, textContent: string): Promise<void> {
    await this.db.runAsync(
      "UPDATE attachments SET text_content = ? WHERE id = ?",
      [textContent, id],
    );
  }
  // Never cleared: once a document went out cut, the turn that carried it stays cut, whatever later turns send.
  async markTextTrimmed(ids: readonly AttachmentId[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.runAsync(
      `UPDATE attachments SET text_trimmed = 1 WHERE id IN (${ids.map(() => "?").join(", ")})`,
      [...ids],
    );
  }
  async delete(id: AttachmentId): Promise<void> {
    await this.db.runAsync("DELETE FROM attachments WHERE id = ?", [id]);
  }
}
