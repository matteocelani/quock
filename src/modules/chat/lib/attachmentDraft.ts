// The composer's attachment draft: what a pick becomes (a verdict at once, a photo still to prepare) and the totals the
// send button reads. Pure, so every rule is testable without a picker.

import { isImageMime, isTextDocument } from "@/modules/chat/lib/documentText";
import { isPdf } from "@/modules/chat/lib/pdfDocument";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_TOTAL_BYTES,
} from "@/modules/chat/constants";
import type {
  UiAttachment,
  UiAttachmentInvalidReason,
} from "@/modules/chat/types";

export function deriveFilename(uri: string, fallback: string): string {
  const trimmed = uri.split("?")[0] ?? uri;
  const last = trimmed.split("/").pop();
  return last && last.length > 0 ? last : fallback;
}

// Runs at pick time so the tile carries the verdict and Send can stay off without a wire round-trip.
export function validateAttachment(
  sizeBytes: number,
  mimeType: string | undefined,
  filename: string,
): UiAttachmentInvalidReason | null {
  if (sizeBytes > ATTACHMENT_MAX_BYTES) return "too_large";
  // Images ride the vision path; text/code docs are inlined on send; a PDF does both (text layer for every model,
  // rendered pages for vision ones). Everything else (docx/binary) is unsupported.
  if (
    isImageMime(mimeType) ||
    isTextDocument(mimeType, filename) ||
    isPdf(mimeType, filename)
  )
    return null;
  return "unsupported_type";
}

// Monotonic per-session counter for unique attachment ids, so the same file picked twice stays two tiles.
let attachmentSeq = 0;

export interface AttachmentSource {
  filename: string;
  uri: string;
  data?: Uint8Array;
  mimeType?: string;
  originalWidth?: number;
  originalHeight?: number;
}

// A valid photo starts as `preparing`: its resize and byte read run right after the pick, behind a ring the user can cancel.
export function buildAttachment(
  base: AttachmentSource,
  sizeBytes: number,
): UiAttachment {
  const invalidReason = validateAttachment(sizeBytes, base.mimeType, base.filename);
  const shouldPrepare =
    invalidReason === null && base.data === undefined && isImageMime(base.mimeType);
  const payload: UiAttachment = {
    id: `att-${(attachmentSeq += 1)}`,
    filename: base.filename,
    uri: base.uri,
    sizeBytes,
    status:
      invalidReason !== null ? "invalid" : shouldPrepare ? "preparing" : "ready",
  };
  if (base.data !== undefined) payload.data = base.data;
  if (base.mimeType !== undefined) payload.mimeType = base.mimeType;
  if (base.originalWidth !== undefined) payload.originalWidth = base.originalWidth;
  if (base.originalHeight !== undefined) payload.originalHeight = base.originalHeight;
  if (invalidReason !== null) payload.invalidReason = invalidReason;
  return payload;
}

// What a prepared photo becomes: its real size can push it past the cap the estimate missed.
export function settlePrepared(prepared: UiAttachment): UiAttachment {
  const { progress: _progress, ...rest } = prepared;
  if (rest.sizeBytes > ATTACHMENT_MAX_BYTES) {
    return { ...rest, status: "invalid", invalidReason: "too_large" };
  }
  return { ...rest, status: "ready" };
}

// A photo is bad for a model that cannot see it, whatever stage it is in.
export function applyVisionGate(
  attachments: readonly UiAttachment[],
  hasVision: boolean,
): UiAttachment[] {
  return attachments.map((a) => {
    if (a.status === "invalid" || hasVision) return a;
    if (!isImageMime(a.mimeType)) return a;
    const { progress: _progress, ...rest } = a;
    return { ...rest, status: "invalid", invalidReason: "vision_required" };
  });
}

// Together the ready items can pass the cap a message carries even when no single one does. `keptBytes` is what an edited
// message has already, which alone never holds the edit back.
export function isTotalTooLarge(attachments: readonly UiAttachment[], keptBytes = 0): boolean {
  const added = attachments
    .filter((a) => a.status === "ready")
    .reduce((sum, a) => sum + a.sizeBytes, 0);
  return added > 0 && added + keptBytes > ATTACHMENT_MAX_TOTAL_BYTES;
}
