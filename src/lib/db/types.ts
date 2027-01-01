// Repository-layer types, decoupled from `codegen/gotypes.gen.ts` so storage can evolve independently from the wire format.

import type {
  AttachmentId,
  ChatId,
  FactId,
  MemoryChangeId,
  MessageId,
} from "@/lib/types/ids";

// The scope of everything made without an Ollama account (Use On-Device Only); a sign-in adopts it.
export const LOCAL_ACCOUNT_ID = "";

export type MessageRole = "user" | "assistant" | "tool";
// Assistant lifecycle: pending -> streaming -> complete|error|interrupted. User and tool rows are always `complete`.
export type MessageStatus =
  | "pending"
  | "streaming"
  | "complete"
  | "error"
  | "interrupted";
// Discriminator persisted to `messages.error_code` so AssistantMessage can pick copy and gate Retry.
// `subscription` is the usage limit (kept as persisted); the other three each have their own card and way out.
export type MessageErrorCode =
  | "network"
  | "cloud"
  | "subscription"
  | "rateLimited"
  | "tooLong"
  | "declined"
  // On-device only: the model's files no longer match what was downloaded, or it does not fit in free memory.
  | "modelDamaged"
  | "lowMemory"
  // The Ollama on this Mac only.
  | "ollamaStopped"
  | "ollamaRefused"
  | "ollamaBusy"
  | "cloudOff"
  | "signedOut"
  | "accountChanged"
  | "noConsent"
  | "runnerStopped"
  | "modelMissing"
  | "modelOutdated"
  | "unknown";
export interface DbChat {
  id: ChatId;
  title: string;
  createdAt: number;
  updatedAt: number;
  syncedAt: number | null;
  // Model NAME this chat is bound to; NULL means "not started yet" → shows the live global default until the first send locks it in.
  model: string | null;
  // Sticky composer toggles remembered per chat (both default false). Reset to false when the bound model loses the capability.
  thinkEnabled: boolean;
  webSearchEnabled: boolean;
  // Where a branch came from; both null for a chat that was started fresh. The parent may since have been deleted.
  parentChatId: ChatId | null;
  parentMessageId: MessageId | null;
}

export interface DbMessage {
  id: MessageId;
  chatId: ChatId;
  role: MessageRole;
  content: string;
  thinking: string | null;
  model: string | null;
  createdAt: number;
  updatedAt: number;
  thinkingTimeStart: number | null;
  thinkingTimeEnd: number | null;
  status: MessageStatus;
  errorCode: MessageErrorCode | null;
  // True when a web-search tool call failed during this turn; the model still answered, but the bubble shows a non-fatal "Web search unavailable" note.
  webSearchFailed: boolean;
  // Modes active when a USER turn was sent — drives the small read-only indicators on the bubble. Always false on assistant/tool rows.
  sentWithThink: boolean;
  sentWithWebSearch: boolean;
  // A web tool actually ran for this assistant turn (set on user turns only by the migration for older chats).
  hasReadWeb: boolean;
  // Which version of this reply the row holds (zero-based) and how many exist. The row IS the selected version, so
  // history, memory gating and copy all read it directly; the others live in `message_versions`.
  versionIndex: number;
  versionCount: number;
}

export interface DbAttachment {
  id: AttachmentId;
  messageId: MessageId;
  filename: string;
  mimeType: string | null;
  data: Uint8Array;
  // Local picker URI captured at attach time; null for pre-migration rows.
  uri: string | null;
  sizeBytes: number;
  // Extracted text kept for replay, as JSON pages for a PDF. NULL when the text can be re-decoded from `data`.
  textContent: string | null;
  // Set when the app derived this row from another attachment (a rendered PDF page): shown to the model, hidden from
  // the bubble, since the user attached the document and not its pages.
  derivedFrom: AttachmentId | null;
  // The character budget cut this document's text on the wire; the sent tile keeps a lasting "Trimmed" tag.
  isTextTrimmed: boolean;
}

// One durable note the model saved about the user. Account-scoped in storage; the account id never leaves the repository.
export interface DbMemoryFact {
  id: FactId;
  content: string;
  createdAt: number;
}

export interface ChatSummary {
  id: ChatId;
  title: string;
  excerpt: string;
  updatedAt: number;
  /** Approximate on-device bytes used by this chat (message content + thinking + attachment blobs). */
  sizeBytes: number;
  isPinned: boolean;
  // A reply finished here while another chat was open; cleared when this one is opened.
  isUnread: boolean;
  // The chat this one was branched from, if any.
  parentChatId: ChatId | null;
}

// One page a reply read through a web tool, in reading order; the Sources row and sheet render these.
export interface DbMessageSource {
  title: string;
  url: string;
}

export type MemoryChangeKind = "saved" | "forgot";

// A fact a reply saved or forgot, kept per message so the quiet line under it can say so and Undo can revert just that change.
export interface DbMemoryChange {
  id: MemoryChangeId;
  kind: MemoryChangeKind;
  // The live memory row a save created; null for a forget, whose row is gone.
  factId: FactId | null;
  content: string;
  isUndone: boolean;
}

// One chat whose messages contain the search term: its newest matching message, for the "In Messages" row.
export interface MessageSearchHit {
  chatId: ChatId;
  messageId: MessageId;
  content: string;
}
