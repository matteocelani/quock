// Sends an edited message, with the files added to it meanwhile, and offers it again when that fails.

import { useCallback } from "react";
import { isSaidOnReply } from "@/lib/api/errors";
import { editFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { MessageId } from "@/lib/types/ids";
import type { UseSendMessageResult } from "@/modules/chat/hooks/useSendMessage";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import type { EditFiles } from "@/modules/chat/types";

interface UseRunEditArgs extends Pick<UseSendMessageResult, "abort" | "editAndResend"> {
  isStreaming: boolean;
  // Anything but a reply being written, which the edit replaces.
  isBusy: () => boolean;
}

type RunEdit = (userMessageId: MessageId, newContent: string, files?: EditFiles) => void;

export function useRunEdit({ abort, editAndResend, isStreaming, isBusy }: UseRunEditArgs): RunEdit {
  const toast = useToast();
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  return useCallback(
    (userMessageId, newContent, files): void => {
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isBusy()) return;
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask". The pipeline's teardown is ownership-gated, so the
      // aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) abort();
      // Once the message has its files, Try Again must not give them to it a second time.
      let unstored = files;
      const resend = (): Promise<void> => {
        if (unstored === undefined) return editAndResend(userMessageId, newContent);
        const { attachments, onStored } = unstored;
        // Leaving the chat drops the tiles, so their files are held until the rows name them.
        let endHold = (): void => undefined;
        const isStored = new Promise<void>((resolve) => {
          endHold = resolve;
        });
        const sending = editAndResend(userMessageId, newContent, {
          attachments,
          onStored: () => {
            unstored = undefined;
            onStored();
            endHold();
          },
        });
        void keepFilesWhile(Promise.race([isStored, sending]));
        return sending;
      };
      void resend().catch((err: unknown) => {
        console.warn("useRunEdit: editAndResend failed", err);
        if (isSaidOnReply(err)) return; // The reply's own card says so.
        toast(
          editFailedToast((): void => {
            // A Try Again that fails again has nothing new to say, so it only leaves a trace in the log.
            void resend().catch((again: unknown) => console.warn("useRunEdit: Try Again failed", again));
          }),
        );
      });
    },
    [abort, editAndResend, isBusy, isStreaming, stopEdit, toast],
  );
}
