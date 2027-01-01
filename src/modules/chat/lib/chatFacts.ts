// What a menu bar needs to know of the open chat, small enough to stay equal while a reply streams in.

import type { DbMessage } from "@/lib/db/types";

export interface ChatFacts {
  hasUserMessage: boolean;
  hasReply: boolean;
  hasFinishedReply: boolean;
  hasPreviousVersion: boolean;
  hasNextVersion: boolean;
}

export const NO_CHAT_FACTS: ChatFacts = {
  hasUserMessage: false,
  hasReply: false,
  hasFinishedReply: false,
  hasPreviousVersion: false,
  hasNextVersion: false,
};

export function lastReplyOf(messages: readonly DbMessage[]): DbMessage | undefined {
  return messages.findLast((message) => message.role === "assistant");
}

export function chatFacts(messages: readonly DbMessage[]): ChatFacts {
  const reply = lastReplyOf(messages);
  return {
    hasUserMessage: messages.some((message) => message.role === "user"),
    hasReply: reply !== undefined,
    hasFinishedReply: reply?.status === "complete",
    hasPreviousVersion: reply !== undefined && reply.versionIndex > 0,
    hasNextVersion: reply !== undefined && reply.versionIndex < reply.versionCount - 1,
  };
}
