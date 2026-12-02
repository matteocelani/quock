// Pure rules for reply versions: the pager state, which step to take, and what a retry or an edit has to ask first.

import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";

export interface VersionPagerState {
  // One version needs no pager.
  isVisible: boolean;
  // "2 of 3", one-based for the reader.
  label: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
}

// `index` is zero-based and clamped, so a stale index never draws "5 of 3".
export function versionPagerState(
  index: number,
  total: number,
): VersionPagerState {
  const count = Math.max(1, Math.trunc(total));
  const current = Math.min(Math.max(0, Math.trunc(index)), count - 1);
  return {
    isVisible: count > 1,
    label: `${current + 1} of ${count}`,
    canGoPrevious: current > 0,
    canGoNext: current < count - 1,
  };
}

// The index a step lands on, or null at either end (the off arrow does nothing).
export function stepVersionIndex(
  index: number,
  total: number,
  direction: "previous" | "next",
): number | null {
  const state = versionPagerState(index, total);
  const last = Math.max(1, Math.trunc(total)) - 1;
  const current = Math.min(Math.max(0, Math.trunc(index)), last);
  if (direction === "previous") {
    return state.canGoPrevious ? current - 1 : null;
  }
  return state.canGoNext ? current + 1 : null;
}

// A reply is worth keeping as a version only once it actually landed; an error or an empty row is retried in place.
export function isKeepableVersion(
  message: Pick<DbMessage, "status" | "content">,
): boolean {
  return message.status === "complete" && message.content.length > 0;
}

// The pager shows once there is more than one version and nothing is being written into the row.
export function isPagerShown(
  message: Pick<DbMessage, "status" | "versionCount">,
): boolean {
  return (
    message.versionCount > 1 &&
    message.status !== "pending" &&
    message.status !== "streaming"
  );
}

export type RewriteScope = "last" | "older";

// How many turns come after the pair (message, its reply). Zero means the rewrite touches nothing else.
export function turnsAfterReply(
  messages: readonly Pick<DbMessage, "id" | "role">[],
  messageId: MessageId,
): number {
  const index = messages.findIndex((m) => m.id === messageId);
  if (index < 0) return 0;
  // An edited user turn owns the reply right after it; a reply owns itself.
  const replyIndex =
    messages[index].role === "user" && messages[index + 1] !== undefined
      ? index + 1
      : index;
  return Math.max(0, messages.length - 1 - replyIndex);
}

// Retry on the last reply and an edit that only has its own reply after it never ask; anything older does.
export function rewriteScope(
  messages: readonly Pick<DbMessage, "id" | "role">[],
  messageId: MessageId,
): RewriteScope {
  return turnsAfterReply(messages, messageId) > 0 ? "older" : "last";
}
