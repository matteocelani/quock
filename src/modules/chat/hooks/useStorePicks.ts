// Puts the files of a message beside its row, for a new message and an edited one alike: each is read once on the way in,
// and what could not be read or stored is said at once.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { DbAttachment } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import type { AttachmentId, ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { readFailure, serializePdfText } from "@/modules/chat/lib/attachmentText";
import { materializeImageAttachment } from "@/modules/chat/lib/imageUpload";
import { extractPdfText, isPdf, type PdfTextResult } from "@/modules/chat/lib/pdfDocument";
import { readScans } from "@/modules/chat/lib/readScans";
import { gateVisionAttachments } from "@/modules/chat/lib/sendHelpers";
import { describePickFailures, type PickFailure, type SendNotice } from "@/modules/chat/lib/sendNotices";
import type { UiAttachment } from "@/modules/chat/types";

export interface StoredPicks {
  rows: DbAttachment[];
  // Kept for this turn only: the render decision and the password toast are send-time concerns, while the wire content
  // is rebuilt from the rows so a later turn needs no side channel.
  pdfResults: ReadonlyMap<AttachmentId, PdfTextResult>;
  // A failure is on screen: nothing quieter may overwrite it, since the toast store keeps only the last.
  hasSaidFailure: boolean;
}

interface StorePicks {
  // Never rejects: one bad file must not hold back the message.
  store: (messageId: MessageId, files: readonly UiAttachment[], signal: AbortSignal) => Promise<StoredPicks>;
  // Reads the scans among the files just stored. `rows` are all the message's files, whose pictures share one budget.
  readPages: (
    messageId: MessageId,
    rows: readonly DbAttachment[],
    pdfResults: StoredPicks["pdfResults"],
    signal: AbortSignal,
  ) => Promise<SendNotice[]>;
}

export function useStorePicks(chatId: ChatId, hasVision: boolean): StorePicks {
  const { attachments } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  const store = useCallback<StorePicks["store"]>(
    async (messageId, files, signal) => {
      const rows: DbAttachment[] = [];
      const pdfResults = new Map<AttachmentId, PdfTextResult>();
      const pickFailures: PickFailure[] = [];
      // Images are dropped when the active model lacks vision, so neither the rows nor the wire carry what it cannot take.
      for (const att of gateVisionAttachments([...files], hasVision)) {
        try {
          // Optimistically-attached images carry no bytes yet (downscale + byte read were deferred off the attach
          // path). Materialize now — only for what's being sent — to produce the 2048px JPEG bytes + uri the gateway wants.
          const ready = await materializeImageAttachment(att);
          if (ready.data === undefined) {
            throw new Error("attachment has no data after materialize");
          }
          // Read BEFORE the insert so the row is written complete: that stored text is what every later turn replays.
          const pdfResult = isPdf(ready.mimeType, ready.filename) ? await extractPdfText(ready.uri) : null;
          const row = await attachments.add({
            messageId,
            filename: ready.filename,
            mimeType: ready.mimeType ?? null,
            data: ready.data,
            uri: ready.uri,
            sizeBytes: ready.sizeBytes || ready.data.byteLength,
            textContent: pdfResult === null ? null : serializePdfText(pdfResult),
          });
          if (pdfResult !== null) pdfResults.set(row.id, pdfResult);
          // A file that could not be read is empty at every layer, so say so: sending nothing in silence looks exactly
          // like a model that ignored the attachment, and only the prompt would carry the reason.
          const reason = readFailure(ready.filename, ready.mimeType, ready.data, pdfResult);
          if (reason !== null) pickFailures.push({ filename: ready.filename, reason });
          rows.push(row);
        } catch (err) {
          // Best-effort so one bad blob cannot block the rest of the turn, but never silent: the file would otherwise
          // vanish from its own bubble, and the question would be asked about a document the model never got.
          console.warn("useStorePicks: attachment write failed:", err);
          pickFailures.push({ filename: att.filename, reason: "write" });
        }
      }
      // Said before the scans are read, so a locked document is named the moment it is picked rather than after another
      // attachment's OCR, and said once, because a toast per file would leave only the last one on screen.
      const notice = describePickFailures(pickFailures);
      const hasSaidFailure = notice !== null && !signal.aborted;
      if (hasSaidFailure) toast(notice);
      return { rows, pdfResults, hasSaidFailure };
    },
    [attachments, hasVision, toast],
  );
  const readPages = useCallback<StorePicks["readPages"]>(
    async (messageId, rows, pdfResults, signal) => {
      const { pageRows, notices } = await readScans(attachments, rows, pdfResults, { messageId, hasVision, signal });
      // Fresh array and Map: the first patch handed the previous ones to the cache, and mutating those in place
      // changes a cached snapshot behind React's back, so the memoised rows never notice the pages arriving.
      if (pageRows.length > 0) {
        queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) =>
          prev === undefined
            ? prev
            : {
                ...prev,
                messages: [...prev.messages],
                attachmentsByMessage: new Map(prev.attachmentsByMessage).set(messageId, [...rows, ...pageRows]),
              },
        );
      }
      return notices;
    },
    [attachments, chatId, hasVision, queryClient],
  );
  return useMemo(() => ({ store, readPages }), [store, readPages]);
}
