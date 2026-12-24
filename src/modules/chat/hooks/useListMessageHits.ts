// Chats whose message text contains the search term, read from local SQLite once typing pauses.

import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { MessageSearchHit } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { MESSAGE_SEARCH_LIMIT, SEARCH_DEBOUNCE_MS } from "@/modules/chat/constants";

export function useListMessageHits(term: string): UseQueryResult<MessageSearchHit[], Error> {
  const { chats } = useDb();
  const [settled, setSettled] = useState<string>(term);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(term), SEARCH_DEBOUNCE_MS);
    return (): void => clearTimeout(timer);
  }, [term]);
  return useQuery<MessageSearchHit[], Error>({
    queryKey: queryKeys.messageSearch(settled),
    queryFn: () => chats.searchMessages(settled, MESSAGE_SEARCH_LIMIT),
    enabled: settled.length > 0,
    // The previous list stays up while the next one loads, so rows do not blink on every keystroke.
    placeholderData: keepPreviousData,
    // Chat edits invalidate ["chats"], which prefixes this key too.
    staleTime: 0,
  });
}
