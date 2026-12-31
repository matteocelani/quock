// The room under the thread's last turn, which already carries the gap between turns below it.

import type { DbMessage } from "@/lib/db/types";
import { componentLayout } from "@/lib/design/tokens";

// A reply's actions end right at the composer, as drawn; streaming text and an error's card stop a gap above it.
export function threadTailPad(bottomInset: number, isStreaming: boolean, messages: readonly Pick<DbMessage, "status">[]): number {
  const isFlush = !isStreaming && messages.at(-1)?.status !== "error";
  return Math.max(0, bottomInset - (isFlush ? componentLayout.thread.turnGap : 0));
}
