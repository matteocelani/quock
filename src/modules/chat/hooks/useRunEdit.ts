// Sends an edited message, and puts the edit back in the composer when it could not be sent.

import { useCallback, useRef, type RefObject } from "react";
import { isSaidOnReply } from "@/lib/api/errors";
import { editFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseSendMessageResult } from "@/modules/chat/hooks/useSendMessage";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";

interface UseRunEditArgs extends Pick<UseSendMessageResult, "abort" | "editAndResend"> {
  chatId: ChatId;
  // The chat on screen, which may have changed by the time the send fails.
  activeChatIdRef: RefObject<ChatId | null>;
  isStreaming: boolean;
  // Anything but a reply being written, which the edit replaces.
  isBusy: () => boolean;
}

type RunEdit = (userMessageId: MessageId, newContent: string) => void;

export function useRunEdit({ chatId, activeChatIdRef, abort, editAndResend, isStreaming, isBusy }: UseRunEditArgs): RunEdit {
  const toast = useToast();
  const startEdit = useEditMessageStore((st) => st.startEdit);
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  // Try Again outlives this render, so it runs the latest one.
  const runEditRef = useRef<RunEdit>(() => undefined);
  const runEdit = useCallback<RunEdit>(
    (userMessageId, newContent): void => {
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isBusy()) return;
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask". The pipeline's teardown is ownership-gated, so the
      // aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) abort();
      void editAndResend(userMessageId, newContent).catch((err: unknown) => {
        console.warn("useRunEdit: editAndResend failed", err);
        if (isSaidOnReply(err)) return;
        const isStillHere = activeChatIdRef.current === chatId;
        if (isStillHere) startEdit({ chatId, messageId: userMessageId, content: newContent });
        toast(editFailedToast((): void => runEditRef.current(userMessageId, newContent), isStillHere));
      });
    },
    [abort, activeChatIdRef, chatId, editAndResend, isBusy, isStreaming, startEdit, stopEdit, toast],
  );
  runEditRef.current = runEdit;
  return runEdit;
}
