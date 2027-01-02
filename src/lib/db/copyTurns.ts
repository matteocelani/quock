import type { SQLiteDatabase } from "expo-sqlite";
import { asAttachmentId, asMessageId, type AttachmentId, type ChatId, type MessageId } from "@/lib/types/ids";

interface IdRow {
  id: number;
}

type AttachmentCopy = readonly [source: AttachmentId, copy: AttachmentId];

// Every column is copied as stored, timestamps included, so the fork replays and sorts exactly like its source.
export async function copyTurns(
  db: SQLiteDatabase,
  sourceId: ChatId,
  upToMessageId: MessageId,
  forkId: ChatId,
): Promise<void> {
  const sourceMessages = await db.getAllAsync<IdRow>(
    "SELECT id FROM messages WHERE chat_id = ? AND id <= ? ORDER BY id ASC",
    [sourceId, upToMessageId],
  );
  // A reply regenerated away before the copy began would otherwise yield a fork ending on an unanswered question.
  if (sourceMessages.at(-1)?.id !== upToMessageId) {
    throw new Error("ChatRepository.fork: fork point not found");
  }
  let copiedAttachments: readonly AttachmentCopy[] = [];
  for (const message of sourceMessages) {
    const sourceMessageId = asMessageId(message.id);
    const copiedMessage = await db.runAsync(
      "INSERT INTO messages (chat_id, role, content, thinking, model, created_at, updated_at, thinking_time_start, thinking_time_end, status, error_code, web_search_failed, sent_with_think, sent_with_web_search, read_web) SELECT ?, role, content, thinking, model, created_at, updated_at, thinking_time_start, thinking_time_end, status, error_code, web_search_failed, sent_with_think, sent_with_web_search, read_web FROM messages WHERE id = ?",
      [forkId, sourceMessageId],
    );
    // A turn deleted mid-copy (a regenerate tapped meanwhile) copies nothing; failing beats a fork with a hole in it.
    if (copiedMessage.changes !== 1) {
      throw new Error("ChatRepository.fork: a source message vanished");
    }
    const copiedMessageId = asMessageId(copiedMessage.lastInsertRowId);
    // Its memory lines stay behind on purpose: the branch would offer a second Undo for one fact.
    await db.runAsync(
      "INSERT INTO message_sources (message_id, position, title, url) SELECT ?, position, title, url FROM message_sources WHERE message_id = ? ORDER BY position",
      [copiedMessageId, sourceMessageId],
    );
    await db.runAsync(
      "INSERT INTO message_extras (message_id, error_reset_at, step_starts, run_detail) SELECT ?, error_reset_at, step_starts, run_detail FROM message_extras WHERE message_id = ?",
      [copiedMessageId, sourceMessageId],
    );
    const sourceAttachments = await db.getAllAsync<IdRow>(
      "SELECT id FROM attachments WHERE message_id = ? ORDER BY id ASC",
      [sourceMessageId],
    );
    for (const attachment of sourceAttachments) {
      const copiedAttachment = await db.runAsync(
        "INSERT INTO attachments (message_id, filename, mime_type, data, uri, size_bytes, text_content, derived_from, text_trimmed) SELECT ?, filename, mime_type, data, uri, size_bytes, text_content, derived_from, text_trimmed FROM attachments WHERE id = ?",
        [copiedMessageId, attachment.id],
      );
      if (copiedAttachment.changes !== 1) {
        throw new Error("ChatRepository.fork: a source attachment vanished");
      }
      copiedAttachments = [
        ...copiedAttachments,
        [
          asAttachmentId(attachment.id),
          asAttachmentId(copiedAttachment.lastInsertRowId),
        ],
      ];
    }
  }
  // A rendered PDF page still names its source's document; point it at the fork's copy, or the page would be orphaned.
  for (const [sourceAttachmentId, copyId] of copiedAttachments) {
    await db.runAsync(
      "UPDATE attachments SET derived_from = ? WHERE derived_from = ? AND message_id IN (SELECT id FROM messages WHERE chat_id = ?)",
      [copyId, sourceAttachmentId, forkId],
    );
  }
}
