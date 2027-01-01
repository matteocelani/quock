// Sends an edited message, with the files added to it meanwhile, and offers it again when that fails.

import { useCallback } from "react";
import { isSaidOnReply } from "@/lib/api/errors";
import { editFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { MessageId } from "@/lib/types/ids";
import type { UseSendMessageResult } from "@/modules/chat/hooks/useSendMessage";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import type { AddedFiles, UiAttachment } from "@/modules/chat/types";

interface UseRunEditArgs extends Pick<UseSendMessageResult, "abort" | "editAndResend"> {
  isStreaming: boolean;
  // Anything but a reply being written, which the edit replaces.
  isBusy: () => boolean;
}

type RunEdit = (userMessageId: MessageId, newContent: string, added?: AddedFiles) => void;

export function useRunEdit({ abort, editAndResend, isStreaming, isBusy }: UseRunEditArgs): RunEdit {
  const toast = useToast();
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  return useCallback(
    (userMessageId, newContent, added): void => {
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isBusy()) return;
      const resend = (attachments: readonly UiAttachment[]): Promise<void> => {
        if (attachments.length === 0) return editAndResend(userMessageId, newContent);
        // No tray holds the files now, so a sweep waits until the rows name them or the tray has them back.
        let isStored = false;
        let endHold = (): void => undefined;
        const stored = new Promise<void>((resolve) => {
          endHold = resolve;
        });
        const onStored = (): void => {
          isStored = true;
          endHold();
        };
        const sending = editAndResend(userMessageId, newContent, { attachments, onStored }).catch((err: unknown) => {
          if (!isStored) added?.giveBack(attachments);
          throw err;
        });
        void keepFilesWhile(Promise.race([stored, sending]));
        return sending;
      };
      // Taken while the edit is still on: ending it gives the draft what is left in its tray.
      const attachments = added?.take() ?? [];
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask". The pipeline's teardown is ownership-gated, so the
      // aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) abort();
      void resend(attachments).catch((err: unknown) => {
        console.warn("useRunEdit: editAndResend failed", err);
        if (isSaidOnReply(err)) return; // The reply's own card says so.
        toast(
          editFailedToast((): void => {
            // Only the files still waiting: one removed or sent since is not sent again. A Try Again that fails again has
            // nothing new to say, so it only leaves a trace in the log.
            void resend(added?.take() ?? []).catch((again: unknown) => console.warn("useRunEdit: Try Again failed", again));
          }),
        );
      });
    },
    [abort, editAndResend, isBusy, isStreaming, stopEdit, toast],
  );
}
