// The chat a branch came from, for the "Branched from" line. Null when the chat is not a branch or the parent is gone.

import { useQuery } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";

export interface BranchParent {
  id: ChatId;
  title: string;
}

// A parent's title rarely changes while its branch is open; a minute spares the re-read on every mount.
const PARENT_STALE_MS = 60_000;

export function useGetBranchParent(
  chatId: ChatId,
  parentChatId: ChatId | null,
): BranchParent | null {
  const { chats } = useDb();
  const { data } = useQuery<BranchParent | null, Error>({
    queryKey: queryKeys.chatParent(chatId),
    enabled: parentChatId !== null,
    staleTime: PARENT_STALE_MS,
    queryFn: async (): Promise<BranchParent | null> => {
      if (parentChatId === null) return null;
      const parent = await chats.get(parentChatId);
      return parent === null ? null : { id: parent.id, title: parent.title };
    },
  });
  return parentChatId === null ? null : (data ?? null);
}
