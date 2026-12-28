// What a failed turn can go back to: the message it answered, and the last good reply before it.

import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";

export interface TurnsBefore {
  precedingUser: DbMessage | null;
  branchFromId: MessageId | null;
}

export function turnsBefore(messages: readonly DbMessage[], index: number): TurnsBefore {
  const before = messages.slice(0, index).reverse();
  return {
    precedingUser: before.find((m) => m.role === "user") ?? null,
    branchFromId: before.find((m) => m.role === "assistant" && m.status === "complete")?.id ?? null,
  };
}
