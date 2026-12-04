// A chat as plain text for the share sheet: the visible turns only, each prefixed with who said it.

import type { DbMessage } from "@/lib/db/types";

export function chatTranscript(rows: readonly Pick<DbMessage, "role" | "content">[]): string {
  return rows
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.length > 0)
    .map((m) => `${m.role === "user" ? "You" : "Quock"}: ${m.content}`)
    .join("\n\n");
}
