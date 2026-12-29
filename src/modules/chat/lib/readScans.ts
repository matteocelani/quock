// Reads the pages of a scanned PDF while its message is being sent: their text for every model, their pictures for one
// that sees them.

import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { DbAttachment } from "@/lib/db/types";
import type { AttachmentId, MessageId } from "@/lib/types/ids";
import {
  ATTACHMENT_MAX_TOTAL_BYTES,
  PDF_OCR_MAX_PAGES,
} from "@/modules/chat/constants";
import { serializePdfText } from "@/modules/chat/lib/attachmentText";
import {
  closePdfRender,
  mergeOcrPages,
  pageToAttachment,
  pagesToRender,
  renderPdfPages,
  type PdfTextResult,
} from "@/modules/chat/lib/pdfDocument";
import { ocrPages } from "@/modules/chat/lib/pdfOcr";
import {
  noTextReadNotice,
  ocrTextNotStoredNotice,
  pageCutNotice,
  type PageCutCause,
  type SendNotice,
} from "@/modules/chat/lib/sendNotices";

interface ScanTurn {
  messageId: MessageId;
  hasVision: boolean;
  signal: AbortSignal;
}

interface ScanReading {
  // The pages kept as pictures, already stored.
  pageRows: DbAttachment[];
  notices: SendNotice[];
}

// A document whose text layer already says everything skips all of this, which is the fast path. One whose pages
// ARE pictures gets rendered even without vision, because the render is what OCR reads to recover the text.
export async function readScans(
  attachments: Pick<AttachmentRepository, "add" | "setTextContent">,
  rows: readonly DbAttachment[],
  results: ReadonlyMap<AttachmentId, PdfTextResult>,
  { messageId, hasVision, signal }: ScanTurn,
): Promise<ScanReading> {
  // Only what actually rides the wire counts against the budget: a PDF's own blob is stored, never sent.
  const wireBytes = rows
    .filter((a) => a.mimeType?.startsWith("image/") === true)
    .reduce((sum, a) => sum + a.sizeBytes, 0);
  let budget = Math.max(0, ATTACHMENT_MAX_TOTAL_BYTES - wireBytes);
  const pageRows: DbAttachment[] = [];
  const notices: SendNotice[] = [];
  const cutCauses = new Set<PageCutCause>();
  for (const row of rows) {
    if (signal.aborted) break;
    const result = results.get(row.id);
    if (result === undefined) continue;
    const scanned = pagesToRender(result);
    if (scanned.length === 0) continue;
    // A scan is bounded by pages, not by the image budget: that budget exists to cap what rides the wire, and
    // capping the READING with it left a text-only model told less than we had actually extracted.
    const toRead = scanned.slice(0, PDF_OCR_MAX_PAGES);
    const rendered = await renderPdfPages(row.uri ?? "", toRead, signal);
    try {
      if (rendered.isCutShort) cutCauses.add("error");
      if (toRead.length < scanned.length) cutCauses.add("pages");
      // Read the pixels back as text: this is the whole reason a scan is rendered even for a model without
      // vision, and it turns "I cannot read images" into an answer.
      const recognised = await ocrPages(rendered.pages, signal);
      // Stopped halfway: what was read so far must not be stored as the whole document.
      if (signal.aborted) break;
      if (recognised.length > 0) {
        try {
          await attachments.setTextContent(
            row.id,
            serializePdfText(mergeOcrPages(result, recognised)),
          );
        } catch (err) {
          // The wire is rebuilt from the row, so text that failed to store is text this turn does not carry
          // either — and for a vision model the pages hide it, so nothing else would report the loss.
          console.warn("readScans: could not store the OCR text", err);
          notices.push(ocrTextNotStoredNotice(row.filename));
        }
      }
      // The pixels are only worth keeping for a model that can see them; otherwise the render was just the means
      // to the text, and converting it to JPEG and back through JS would be work nobody reads.
      if (!hasVision) {
        // Pages rendered but nothing recognised in them, and no text layer either: the document reaches the model
        // empty. Only when pages DID render, because otherwise the reason is the render and the cut notice says it.
        if (
          rendered.pages.length > 0 &&
          recognised.length === 0 &&
          result.pages.length === 0
        ) {
          notices.push(noTextReadNotice(row.filename));
        }
        continue;
      }
      for (const page of rendered.pages) {
        if (signal.aborted) break;
        const attachment = await pageToAttachment(page, row.filename);
        // A page that would not convert is a page the model never sees, which is exactly what the toast is for.
        if (attachment === null) {
          cutCauses.add("error");
          continue;
        }
        if (attachment.sizeBytes > budget) {
          cutCauses.add("bytes");
          break;
        }
        budget -= attachment.sizeBytes;
        try {
          pageRows.push(
            await attachments.add({
              messageId,
              filename: attachment.filename,
              mimeType: attachment.mimeType,
              data: attachment.data,
              // Its JPEG is already deleted and a derived page is never shown, so there is no path worth storing.
              uri: null,
              sizeBytes: attachment.sizeBytes,
              textContent: null,
              // Marks it as ours, not something the user picked: the bubble hides it, the wire keeps it.
              derivedFrom: row.id,
            }),
          );
        } catch (err) {
          // Best-effort like the picks themselves: a failed page must not reject the send and strand the pending row.
          // It still counts as a page the model will not see, which is what the cut toast exists to say.
          console.warn("readScans: page write failed:", err);
          cutCauses.add("error");
        }
      }
    } finally {
      // Deletes the rendered files too, which is why it can only happen once OCR and the conversion are done.
      await closePdfRender(row.uri ?? "");
    }
  }
  if (cutCauses.size > 0) {
    notices.push(pageCutNotice(cutCauses));
  }
  return { pageRows, notices };
}
