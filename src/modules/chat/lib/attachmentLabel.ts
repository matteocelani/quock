// Display strings for an attachment: a file row's title and meta line, and the one short reason shown under a bad item.

import { ATTACHMENT_MAX_BYTES, ATTACHMENT_MAX_TOTAL_BYTES, BYTES_PER_MB, FOLDER_MIME } from "@/modules/chat/constants";
import { formatBytes } from "@/lib/format/formatBytes";
import type { UiAttachmentInvalidReason } from "@/modules/chat/types";

export interface FileLabel {
  title: string;
  meta: string;
}

// Case is left to the caller: the meta line shows it in capitals, the reason in lowercase.
export function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  if (dot <= 0 || dot === filename.length - 1) return "";
  return filename.slice(dot + 1);
}

export function fileLabel(filename: string, sizeBytes: number): FileLabel {
  const ext = fileExtension(filename);
  const title = ext === "" ? filename : filename.slice(0, filename.length - ext.length - 1);
  const parts = [ext.toUpperCase(), sizeBytes > 0 ? formatBytes(sizeBytes) : ""].filter((p) => p !== "");
  return { title, meta: parts.join(" · ") };
}

// `mimeType` tells a folder, whose name may well end as a file's does.
export function invalidReasonText(reason: UiAttachmentInvalidReason, filename: string, mimeType?: string | null): string {
  if (reason === "too_large") return `Too large · ${Math.floor(ATTACHMENT_MAX_BYTES / BYTES_PER_MB)} MB max`;
  if (reason === "vision_required") return "Needs a vision model";
  if (mimeType === FOLDER_MIME) return "Can’t read a folder";
  const ext = fileExtension(filename);
  return ext === "" ? "Can’t read this file" : `Can’t read .${ext.toLowerCase()}`;
}

export const TOTAL_TOO_LARGE_TEXT = `Over ${Math.floor(ATTACHMENT_MAX_TOTAL_BYTES / BYTES_PER_MB)} MB together. Remove one to send.`;

// The reason as the lines it is drawn on: a photo's column is narrow, so the vision reason breaks by hand after "Needs a".
export function invalidReasonLines(reason: UiAttachmentInvalidReason, filename: string, isPhoto: boolean): string[] {
  if (reason === "vision_required" && isPhoto) return ["Needs a", "vision model"];
  return [invalidReasonText(reason, filename)];
}
