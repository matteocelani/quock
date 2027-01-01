import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";

// The question a row belongs to, itself or the one it answers, so a question and its reply act as one. Null before the
// first question.
export function exchangeOf(messages: readonly DbMessage[], index: number): MessageId | null {
  for (let at = index; at >= 0; at -= 1) {
    const message = messages[at];
    if (message?.role === "user") return message.id;
  }
  return null;
}
