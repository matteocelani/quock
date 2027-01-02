// In-flight UI attachment shape used by AttachSheet, Composer, ChatHome, useSendMessage. The DB layer narrows to DbAttachment via the repository.

import type { MessageId } from "@/lib/types/ids";

// `ready` chips are sendable; `invalid` chips render red and block the send button; `preparing` is a photo still being
// read and shrunk, shown as a ring and holding the send button back until it lands.
export type UiAttachmentStatus = "ready" | "invalid" | "preparing";
export type UiAttachmentInvalidReason =
  | "too_large"
  | "unsupported_type"
  | "vision_required";

export interface UiAttachment {
  // Stable per-pick id (unique even when the same file is attached twice) — used as the React list key.
  id: string;
  filename: string;
  // Upload bytes. OPTIONAL for optimistically-attached images (the downscale + byte read defers to send time);
  // text docs read their bytes at attach for inlining, so they always carry `data`.
  data?: Uint8Array;
  uri: string;
  mimeType?: string;
  // For optimistically-attached images this is the picker's fileSize estimate (or 0 when absent) so the
  // too-large warning still works pre-materialize; it's overwritten with the real downscaled length at send.
  sizeBytes: number;
  // Original picked pixel dimensions, kept so the deferred send-time downscale can size the long-edge resize.
  originalWidth?: number;
  originalHeight?: number;
  status: UiAttachmentStatus;
  // 0..1 while preparing, when the work can report it; the ring spins without a figure otherwise.
  progress?: number;
  invalidReason?: UiAttachmentInvalidReason;
}

// Where a message search hit opens: the chat scrolls to this message and marks the term in it (none when it is empty).
export interface SearchHitTarget {
  messageId: MessageId;
  query: string;
}

// A fresh send that failed before streaming: what goes back into the composer.
export interface FailedSendRestore {
  userId: MessageId;
  text: string;
  attachments: readonly UiAttachment[];
}

// What was added to a message while it was being edited.
export interface EditFiles {
  attachments: readonly UiAttachment[];
  // They are the message's own now: a second try must not give them to it again.
  onStored: () => void;
}

// The same files while they are still the composer's.
export interface AddedFiles {
  // Out of the tray, for a send. Empty for those removed or sent since.
  take: () => readonly UiAttachment[];
  // Into the draft, when that send failed before the message had them; or into the edit of `editedId`, if it is open again.
  giveBack: (files: readonly UiAttachment[], editedId?: MessageId) => void;
}
