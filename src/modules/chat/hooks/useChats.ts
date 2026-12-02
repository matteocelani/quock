// Chats list read straight from local SQLite; staleTime keeps the sidebar warm across focus cycles.

import { useCallback } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatSummary } from "@/lib/db/types";
import { CHATS_STALE_TIME_MS } from "@/modules/chat/constants";
import { usePendingDeleteStore } from "@/modules/chat/stores/pendingDelete.store";
import { queryKeys } from "@/lib/hooks/queryKeys";

export function useChats(): UseQueryResult<ChatSummary[], Error> {
  const { chats } = useDb();
  const hiddenIds = usePendingDeleteStore((s) => s.hiddenIds);
  // Chats waiting out their Undo window are gone from every list at once.
  const hideDeleted = useCallback(
    (rows: ChatSummary[]): ChatSummary[] =>
      hiddenIds.length === 0 ? rows : rows.filter((c) => !hiddenIds.includes(c.id)),
    [hiddenIds],
  );
  return useQuery<ChatSummary[], Error>({
    queryKey: queryKeys.chats(),
    queryFn: () => chats.list(),
    staleTime: CHATS_STALE_TIME_MS,
    select: hideDeleted,
  });
}
