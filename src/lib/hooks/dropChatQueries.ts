// Forgets every cached chat, for when their rows are gone or belong to another account.

import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/hooks/queryKeys";

// A list or chat still on screen (a tiled sidebar, the chat behind the Settings card) reads again: a removed query would
// leave it showing its old rows, or nothing.
export function dropChatQueries(queryClient: QueryClient): void {
  for (const queryKey of [queryKeys.chats(), queryKeys.chatRoot()]) {
    queryClient.removeQueries({ queryKey, type: "inactive" });
    void queryClient.resetQueries({ queryKey, type: "active" });
  }
}
