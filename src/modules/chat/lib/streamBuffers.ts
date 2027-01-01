import type { MessageId } from "@/lib/types/ids";

// Per-call mutable buffer held in a closure so it survives every flush micro-task.
export interface StreamBuffers {
  // Visible answer (inline <think> stripped out); derived from `rawContent` on each chat event.
  content: string;
  // Raw content bytes as streamed, including any inline <think> tags — re-parsed each flush.
  rawContent: string;
  // Reasoning from the dedicated `thinking` stream channel.
  thinking: string;
  // Reasoning parsed out of inline <think> tags in the content stream (kimi-style models).
  inlineThinking: string;
  assistantId: MessageId | null;
  pendingReactFlush: boolean;
  lastDbFlushAt: number;
  pendingDbTimer: ReturnType<typeof setTimeout> | null;
  lastReactFlushAt: number;
  pendingRaf: number | null;
  // Deferred React-flush setTimeout (the pre-rAF wait, or the no-rAF test path); tracked so cancelPending can clear it and no stale flush lands post-abort.
  pendingReactTimer: ReturnType<typeof setTimeout> | null;
  // True once at least one `chat` event has landed, so we can flip the row from pending -> streaming exactly once.
  hasStreamedToken: boolean;
  // Set when a web tool call throws (auth/network) so the completed bubble can show a non-fatal "Web search unavailable" note. The model still answers from what it has.
  webSearchFailed: boolean;
  // A web tool ran in this reply: memory turns read-only for the rest of it, and the row keeps the chat read-only later.
  hasReadWeb: boolean;
  // When the first reasoning arrived and when the answer took over, for "Thought for 8s".
  thinkingStart: number | null;
  thinkingEnd: number | null;
  // When each named reasoning step appeared; persisted once the reply settles.
  stepStarts: number[];
}
