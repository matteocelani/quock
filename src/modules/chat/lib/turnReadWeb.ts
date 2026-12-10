import type { DbMessage } from "@/lib/db/types";

// Whether a web tool really ran for the user turn at `userIndex`: the Search toggle is on by default, so the flag sent
// with the turn says nothing. Its replies record the run; the migration marked pre-tracking user rows themselves.
export function hasTurnReadWeb(
  messages: readonly Pick<DbMessage, "role" | "hasReadWeb">[],
  userIndex: number,
): boolean {
  if (messages[userIndex]?.hasReadWeb === true) return true;
  for (let i = userIndex + 1; i < messages.length; i += 1) {
    const row = messages[i];
    if (row === undefined || row.role === "user") return false;
    if (row.hasReadWeb) return true;
  }
  return false;
}
