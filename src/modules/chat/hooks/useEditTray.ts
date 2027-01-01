// The composer's tray while a message is edited: only what was added to that message. The draft's own files wait with the
// draft's words, and the files the message already has count towards what it may carry.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { UiAttachment } from "@/modules/chat/types";

interface UseEditTrayArgs {
  chatId: ChatId;
  editingId: MessageId | null;
  attachments: UiAttachment[];
  onAttach: (file: UiAttachment) => boolean;
}

export interface EditTray {
  tray: UiAttachment[];
  // What the edited message weighs already; 0 for a new message.
  keptBytes: number;
  // The tray and the edited message's own files together.
  count: number;
  // `onAttach`, refusing what would take the edited message past its limit.
  attach: (file: UiAttachment) => boolean;
}

interface Aside {
  isEditing: boolean;
  ids: ReadonlySet<string>;
}

export function useEditTray({ chatId, editingId, attachments, onAttach }: UseEditTrayArgs): EditTray {
  const queryClient = useQueryClient();
  const isEditing = editingId !== null;
  const [aside, setAside] = useState<Aside>({ isEditing: false, ids: new Set() });
  // Set while rendering: a frame later, the draft's files would have stood in the edit.
  if (aside.isEditing !== isEditing) {
    setAside({ isEditing, ids: new Set(isEditing ? attachments.map(({ id }) => id) : []) });
  }
  const tray = useMemo(() => (isEditing ? attachments.filter(({ id }) => !aside.ids.has(id)) : attachments), [aside, attachments, isEditing]);
  // Read once: a message's files do not change while it is edited, and following the cache would follow every step of a reply.
  const kept = useMemo(() => {
    if (editingId === null) return [];
    const rows = queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId))?.attachmentsByMessage.get(editingId) ?? [];
    return rows.filter(({ derivedFrom }) => derivedFrom === null);
  }, [chatId, editingId, queryClient]);
  const count = tray.length + kept.length;
  // Counted here and not from a render: two drops in a row are both read before the first one shows.
  const countRef = useRef<number>(count);
  countRef.current = count;
  const attach = useCallback(
    (file: UiAttachment): boolean => {
      if (countRef.current >= ATTACHMENT_SELECTION_LIMIT || !onAttach(file)) return false;
      countRef.current += 1;
      return true;
    },
    [onAttach],
  );
  return { tray, keptBytes: kept.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0), count, attach };
}
