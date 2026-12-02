// The chat a branch came from, for the "Branched from" line. Null when the chat is not a branch or the parent is gone.

import { useQuery } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId } from "@/lib/types/ids";

export interface BranchParent {
  id: ChatId;
  title: string;
}

export function useBranchParent(
  chatId: ChatId,
  parentChatId: ChatId | null,
): BranchParent | null {
  const { chats } = useDb();
  const { data } = useQuery<BranchParent | null, Error>({
    queryKey: queryKeys.chatParent(chatId),
    enabled: parentChatId !== null,
    queryFn: async (): Promise<BranchParent | null> => {
      if (parentChatId === null) return null;
      const parent = await chats.get(parentChatId);
      return parent === null ? null : { id: parent.id, title: parent.title };
    },
  });
  return parentChatId === null ? null : (data ?? null);
}
