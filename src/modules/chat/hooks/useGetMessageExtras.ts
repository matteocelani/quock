// Sources, memory changes and run facts of every reply in a chat, indexed by message id for the reply rows.

import { useQuery } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { queryKeys } from "@/lib/hooks/queryKeys";

const NO_EXTRAS: ReadonlyMap<MessageId, MessageExtras> = new Map();

export function useGetMessageExtras(
  chatId: ChatId,
): ReadonlyMap<MessageId, MessageExtras> {
  const { extras } = useDb();
  const { data } = useQuery<ReadonlyMap<MessageId, MessageExtras>, Error>({
    queryKey: queryKeys.messageExtras(chatId),
    queryFn: () => extras.listByChat(chatId),
    // Written by the stream pipeline and Undo, both of which invalidate it; nothing else changes these rows.
    staleTime: Infinity,
  });
  return data ?? NO_EXTRAS;
}
