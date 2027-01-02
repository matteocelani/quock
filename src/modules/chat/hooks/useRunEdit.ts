// Sends an edited message with the files added to it, and puts the edit back in the composer when it could not be sent.

import { useCallback, useRef, type RefObject } from "react";
import { isSaidOnReply } from "@/lib/api/errors";
import { editFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseSendMessageResult } from "@/modules/chat/hooks/useSendMessage";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import type { AddedFiles } from "@/modules/chat/types";

interface UseRunEditArgs extends Pick<UseSendMessageResult, "abort" | "editAndResend"> {
  chatId: ChatId;
  // The chat on screen, which may have changed by the time the send fails.
  activeChatIdRef: RefObject<ChatId | null>;
  isStreaming: boolean;
  // Anything but a reply being written, which the edit replaces.
  isBusy: () => boolean;
}

// Whether the composer holds this message's edit now, rather than another one or a draft.
function isEditOpen(chatId: ChatId, messageId: MessageId): boolean {
  const { editing } = useEditMessageStore.getState();
  return editing !== null && editing.chatId === chatId && editing.messageId === messageId;
}

type RunEdit = (userMessageId: MessageId, newContent: string, added?: AddedFiles) => void;

export function useRunEdit({ chatId, activeChatIdRef, abort, editAndResend, isStreaming, isBusy }: UseRunEditArgs): RunEdit {
  const toast = useToast();
  const startEdit = useEditMessageStore((st) => st.startEdit);
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  // Try Again outlives this render, so it runs the latest one.
  const runEditRef = useRef<RunEdit>(() => undefined);
  const runEdit = useCallback<RunEdit>(
    (userMessageId, newContent, added): void => {
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isBusy()) return;
      // Taken while the edit is still on: ending it gives the draft what is left in its tray.
      const attachments = added?.take() ?? [];
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      if (isEditOpen(chatId, userMessageId)) stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask". The pipeline's teardown is ownership-gated, so the
      // aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) abort();
      let isStored = false;
      let endHold = (): void => undefined;
      const stored = new Promise<void>((resolve) => {
        endHold = resolve;
      });
      const onStored = (): void => {
        isStored = true;
        endHold();
      };
      const resent =
        attachments.length === 0
          ? editAndResend(userMessageId, newContent)
          : editAndResend(userMessageId, newContent, { attachments, onStored });
      const sending = resent.catch((err: unknown) => {
        console.warn("useRunEdit: editAndResend failed", err);
        const isSaid = isSaidOnReply(err);
        // An edit opened meanwhile keeps the field.
        const canReturn = !isSaid && activeChatIdRef.current === chatId && useEditMessageStore.getState().editing === null;
        if (canReturn) startEdit({ chatId, messageId: userMessageId, content: newContent });
        // After the edit is open again, so the files return to its tray and not to the draft behind it.
        if (!isStored) added?.giveBack(attachments, userMessageId);
        if (isSaid) return;
        const tryAgain = (): void => {
          // Back in the field the text may have been corrected since: what it holds now is what goes.
          if (isEditOpen(chatId, userMessageId)) useComposerRestoreStore.getState().sendAgain(chatId);
          else runEditRef.current(userMessageId, newContent, added);
        };
        toast(editFailedToast(tryAgain, canReturn));
      });
      // No tray holds the files now, so a sweep waits until the rows name them or the tray has them back.
      if (attachments.length > 0) void keepFilesWhile(Promise.race([stored, sending]));
    },
    [abort, activeChatIdRef, chatId, editAndResend, isBusy, isStreaming, startEdit, stopEdit, toast],
  );
  runEditRef.current = runEdit;
  return runEdit;
}
