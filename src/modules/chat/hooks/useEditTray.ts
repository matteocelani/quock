// What the composer's tray holds: the draft's files, or while a message is edited the list of what was added to it. The
// two are apart, so an edit neither shows nor counts the draft's own files.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { type AttachmentDraft, useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { UiAttachment } from "@/modules/chat/types";

interface UseEditTrayArgs {
  chatId: ChatId;
  editingId: MessageId | null;
  attachments: UiAttachment[];
  onAttach: AttachmentDraft["add"];
  onRemoveAttachment: (id: string) => void;
}

export interface EditTray {
  tray: UiAttachment[];
  // What the edited message weighs already; 0 for a new message.
  keptBytes: number;
  // The tray and the edited message's own files together.
  count: number;
  attach: AttachmentDraft["add"];
  remove: (id: string) => void;
  // Hands over the files of an edit on its way, or of one that failed and waits in the draft. What is gone stays gone.
  take: (ids: ReadonlySet<string>) => UiAttachment[];
}

export function useEditTray({ chatId, editingId, attachments, onAttach, onRemoveAttachment }: UseEditTrayArgs): EditTray {
  const queryClient = useQueryClient();
  // Read once: a message's files do not change while it is edited, and following the cache would follow every step of a reply.
  const kept = useMemo(() => {
    if (editingId === null) return [];
    const rows = queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId))?.attachmentsByMessage.get(editingId) ?? [];
    return rows.filter(({ derivedFrom }) => derivedFrom === null);
  }, [chatId, editingId, queryClient]);
  const added = useAttachmentDraft(ATTACHMENT_SELECTION_LIMIT - kept.length);
  const isEditing = editingId !== null;
  const tray = isEditing ? added.attachments : attachments;
  const latest = { chatId, editingId, attachments, added, onAttach, onRemoveAttachment };
  const latestRef = useRef(latest);
  const takenRef = useRef<Set<string>>(new Set());
  const editedRef = useRef({ chatId, editingId });
  // An edit left unsent, for another message or for none, gives what was added to it to the draft. Before the paint, or it
  // would show for a frame under the next message.
  useLayoutEffect(() => {
    latestRef.current = latest;
    const left = editedRef.current;
    if (left.editingId === editingId && left.chatId === chatId) return;
    editedRef.current = { chatId, editingId };
    for (const file of added.attachments) {
      added.remove(file.id);
      if (left.chatId === chatId && !takenRef.current.has(file.id)) onAttach(file, true);
    }
  });
  // A picker can hand its files over after the edit it was opened in has ended: those go where they show, to the draft.
  const attachToEdit = useCallback<AttachmentDraft["add"]>(
    (file, ...rest) => {
      const { chatId: openChatId, editingId: openId, added: edit } = latestRef.current;
      if (openId !== editingId || openChatId !== chatId) return onAttach(file, ...rest);
      // Back from a send that failed: it is the edit's again, and the draft's once the edit ends.
      takenRef.current.delete(file.id);
      return edit.add(file, ...rest);
    },
    [chatId, editingId, onAttach],
  );
  const take = useCallback((ids: ReadonlySet<string>): UiAttachment[] => {
    const { attachments: draft, added: edit, onRemoveAttachment: removeFromDraft } = latestRef.current;
    const fromEdit = edit.attachments.filter(({ id }) => ids.has(id));
    const fromDraft = draft.filter(({ id }) => ids.has(id));
    fromEdit.forEach(({ id }) => {
      takenRef.current.add(id);
      edit.remove(id);
    });
    fromDraft.forEach(({ id }) => removeFromDraft(id));
    return [...fromEdit, ...fromDraft];
  }, []);
  return {
    tray,
    keptBytes: kept.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0),
    count: tray.length + kept.length,
    attach: isEditing ? attachToEdit : onAttach,
    remove: isEditing ? added.remove : onRemoveAttachment,
    take,
  };
}
